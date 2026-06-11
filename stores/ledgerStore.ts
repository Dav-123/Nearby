import { create } from 'zustand';
import { LedgerTransaction } from '../types';
import { getAllTransactions, insertLedgerTransaction } from '../lib/db';
import { generateUUID, signMessage } from '../lib/crypto';
import { buildLedgerPacket } from '../lib/gossipEngine';

interface LedgerState {
  transactions: LedgerTransaction[];
  isLoading: boolean;

  loadTransactions: () => Promise<void>;
  createTransaction: (params: {
    senderDeviceId: string;
    receiverDeviceId: string;
    amount: string;
    currency: string;
    description: string;
    privateKey: string;
    broadcast: (p: any) => void;
  }) => Promise<LedgerTransaction>;
  receiveTransaction: (tx: LedgerTransaction) => Promise<void>;
  getBalance: (deviceId: string) => string;
}

export const useLedgerStore = create<LedgerState>((set, get) => ({
  transactions: [],
  isLoading: false,

  loadTransactions: async () => {
    set({ isLoading: true });
    try {
      const txs = await getAllTransactions();
      set({ transactions: txs, isLoading: false });
    } catch {
      set({ isLoading: false });
    }
  },

  createTransaction: async (params) => {
    const id = generateUUID();
    const timestamp = Date.now();
    const content = `${id}:${params.senderDeviceId}:${params.receiverDeviceId}:${params.amount}:${timestamp}`;
    const signature = await signMessage(content, params.privateKey);

    const tx: LedgerTransaction = {
      id,
      sender_device_id: params.senderDeviceId,
      receiver_device_id: params.receiverDeviceId,
      amount: params.amount,
      currency: params.currency,
      description: params.description,
      status: 'pending',
      timestamp,
      signature,
      synced: false,
    };

    await insertLedgerTransaction(tx);
    set((state) => ({ transactions: [tx, ...state.transactions] }));

    const packet = buildLedgerPacket(tx);
    params.broadcast(packet);

    return tx;
  },

  receiveTransaction: async (tx: LedgerTransaction) => {
    await insertLedgerTransaction(tx);
    set((state) => {
      const exists = state.transactions.find((t) => t.id === tx.id);
      if (exists) return state;
      return { transactions: [tx, ...state.transactions] };
    });
  },

  getBalance: (deviceId: string) => {
    const { transactions } = get();
    let balance = 0;
    for (const tx of transactions) {
      if (tx.status === 'confirmed' || tx.status === 'pending') {
        if (tx.receiver_device_id === deviceId) {
          balance += parseFloat(tx.amount) || 0;
        }
        if (tx.sender_device_id === deviceId) {
          balance -= parseFloat(tx.amount) || 0;
        }
      }
    }
    return balance.toFixed(2);
  },
}));
