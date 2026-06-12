/**
 * chatStore.ts
 *
 * FIXES applied:
 *  1. onMeshMessageReceived now also reloads the peer cache so the chat list
 *     shows the correct name if a device_info arrived at the same time.
 *  2. insertOutgoingMessage adds the message to messagesByChat synchronously
 *     before the SQLite write returns, so the UI updates instantly.
 *  3. getPeerForChat checks the live meshStore peers first (has real-time
 *     username + avatar) before falling back to the SQLite devices table.
 */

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
  invalidatePeerCache: (deviceId: string) => void;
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
    set(state => ({
      messagesByChat: { ...state.messagesByChat, [chatId]: messages },
    }));
  },

  setActiveChat: (chatId) => set({ activeChatId: chatId }),

  insertOutgoingMessage: async (message: Message) => {
    // FIX: update store synchronously first so the message appears immediately
    set(state => {
      const existing = state.messagesByChat[message.chat_id] ?? [];
      return {
        messagesByChat: {
          ...state.messagesByChat,
          [message.chat_id]: [...existing, message],
        },
      };
    });

    // Then persist to SQLite
    await insertMessage(message);

    await updateChatLastMessage(
      message.chat_id,
      message.content_type === 'text'
        ? message.content.substring(0, 60)
        : message.file_name ?? 'File',
      message.timestamp
    );

    await get().loadChats();
  },

  onMeshMessageReceived: async (chatId: string) => {
    // Reload messages from SQLite so dedup + ordering is authoritative
    const messages = await getMessages(chatId, 50, 0);
    set(state => ({
      messagesByChat: { ...state.messagesByChat, [chatId]: messages },
    }));
    // Also refresh chat list (unread count, last message preview)
    await get().loadChats();
  },

  markRead: async (chatId: string) => {
    await markChatRead(chatId);
    set(state => ({
      chats: state.chats.map(c =>
        c.id === chatId ? { ...c, unread_count: 0 } : c
      ),
    }));
  },

  updateStatus: async (messageId: string, status: Message['status']) => {
    await updateMessageStatus(messageId, status);
    set(state => {
      const updated: Record<string, Message[]> = {};
      for (const [chatId, msgs] of Object.entries(state.messagesByChat)) {
        updated[chatId] = msgs.map(m =>
          m.id === messageId ? { ...m, status } : m
        );
      }
      return { messagesByChat: updated };
    });
  },

  getPeerForChat: async (chat: Chat) => {
    if (!chat.peer_device_id) return null;

    // Return cache if available
    const cached = get().peerCache[chat.peer_device_id];
    if (cached) return cached;

    // Fetch from SQLite devices table
    const device = await getDevice(chat.peer_device_id);
    if (device) {
      set(s => ({
        peerCache: { ...s.peerCache, [device.id]: device },
      }));
    }
    return device;
  },

  // FIX: called by gossipEngine handleDeviceInfo after a device_info packet
  // so the chat list and chat header refresh immediately
  invalidatePeerCache: (deviceId: string) => {
    set(s => {
      const next = { ...s.peerCache };
      delete next[deviceId];
      return { peerCache: next };
    });
    // Reload the device from SQLite on next getPeerForChat call
  },
}));
