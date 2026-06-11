import { create } from 'zustand';
import { Chat, Message, Device } from '../types';
import {
  getAllChats,
  getMessages,
  insertMessage,
  updateMessageStatus,
  markChatRead,
  getDevice,
  updateChatLastMessage,
  incrementUnread,
  getOrCreateChat,
} from '../lib/db';

interface ChatState {
  chats: Chat[];
  messagesByChat: Record<string, Message[]>;
  activeChatId: string | null;
  peerCache: Record<string, Device>;

  loadChats: () => Promise<void>;
  loadMessages: (chatId: string) => Promise<void>;
  setActiveChat: (chatId: string | null) => void;
  insertOutgoingMessage: (message: Message) => Promise<void>;
  onMeshMessageReceived: (chatId: string) => Promise<void>;
  markRead: (chatId: string) => Promise<void>;
  updateStatus: (messageId: string, status: Message['status']) => Promise<void>;
  getPeerForChat: (chat: Chat) => Promise<Device | null>;
}

export const useChatStore = create<ChatState>((set, get) => ({
  chats: [],
  messagesByChat: {},
  activeChatId: null,
  peerCache: {},

  loadChats: async () => {
    const chats = await getAllChats();
    set({ chats });
  },

  loadMessages: async (chatId: string) => {
    const messages = await getMessages(chatId, 50, 0);
    set((state) => ({
      messagesByChat: { ...state.messagesByChat, [chatId]: messages },
    }));
  },

  setActiveChat: (chatId: string | null) => {
    set({ activeChatId: chatId });
  },

  insertOutgoingMessage: async (message: Message) => {
    await insertMessage(message);
    set((state) => {
      const existing = state.messagesByChat[message.chat_id] || [];
      return {
        messagesByChat: {
          ...state.messagesByChat,
          [message.chat_id]: [...existing, message],
        },
      };
    });
    await updateChatLastMessage(
      message.chat_id,
      message.content_type === 'text' ? message.content.substring(0, 60) : message.file_name || 'File',
      message.timestamp
    );
    await get().loadChats();
  },

  onMeshMessageReceived: async (chatId: string) => {
    const messages = await getMessages(chatId, 50, 0);
    set((state) => ({
      messagesByChat: {
        ...state.messagesByChat,
        [chatId]: messages,
      },
    }));
    await get().loadChats();
  },

  markRead: async (chatId: string) => {
    await markChatRead(chatId);
    set((state) => ({
      chats: state.chats.map((c) =>
        c.id === chatId ? { ...c, unread_count: 0 } : c
      ),
    }));
  },

  updateStatus: async (messageId: string, status: Message['status']) => {
    await updateMessageStatus(messageId, status);
    set((state) => {
      const updated: Record<string, Message[]> = {};
      for (const [chatId, msgs] of Object.entries(state.messagesByChat)) {
        updated[chatId] = msgs.map((m) =>
          m.id === messageId ? { ...m, status } : m
        );
      }
      return { messagesByChat: updated };
    });
  },

  getPeerForChat: async (chat: Chat) => {
    const state = get();
    if (!chat.peer_device_id) return null;
    if (state.peerCache[chat.peer_device_id]) {
      return state.peerCache[chat.peer_device_id];
    }
    const device = await getDevice(chat.peer_device_id);
    if (device) {
      set((s) => ({
        peerCache: { ...s.peerCache, [device.id]: device },
      }));
    }
    return device;
  },
}));
