import { create } from 'zustand';
import { MarketplaceListing } from '../types';
import { getAllListings, upsertMarketplaceListing } from '../lib/db';
import { buildListingPacket } from '../lib/gossipEngine';

interface MarketplaceState {
  listings: MarketplaceListing[];
  myListings: MarketplaceListing[];
  isLoading: boolean;
  searchQuery: string;
  activeFilter: 'nearby' | 'newest' | 'trending' | 'files';

  loadListings: () => Promise<void>;
  createListing: (listing: MarketplaceListing, broadcast: (p: any) => void) => Promise<void>;
  receiveBroadcastListing: (listing: MarketplaceListing) => void;
  setSearchQuery: (q: string) => void;
  setFilter: (f: MarketplaceState['activeFilter']) => void;
  getFilteredListings: () => MarketplaceListing[];
}

export const useMarketplaceStore = create<MarketplaceState>((set, get) => ({
  listings: [],
  myListings: [],
  isLoading: false,
  searchQuery: '',
  activeFilter: 'newest',

  loadListings: async () => {
    set({ isLoading: true });
    try {
      const all = await getAllListings();
      set({
        listings: all,
        myListings: all.filter((l) => l.is_local),
        isLoading: false,
      });
    } catch {
      set({ isLoading: false });
    }
  },

  createListing: async (listing: MarketplaceListing, broadcast: (p: any) => void) => {
    await upsertMarketplaceListing(listing);

    set((state) => ({
      listings: [listing, ...state.listings],
      myListings: [listing, ...state.myListings],
      // Reset search/filter so a freshly created listing isn't hidden by
      // whatever the user had active before tapping "List Item".
      searchQuery: '',
      activeFilter: 'newest',
    }));

    const packet = buildListingPacket(listing);
    broadcast(packet);
  },

  receiveBroadcastListing: (listing: MarketplaceListing) => {
    set((state) => {
      const exists = state.listings.find((l) => l.id === listing.id);
      if (exists) {
        return {
          listings: state.listings.map((l) =>
            l.id === listing.id ? { ...l, hop_count: listing.hop_count } : l
          ),
        };
      }
      return { listings: [listing, ...state.listings] };
    });
  },

  setSearchQuery: (q: string) => {
    set({ searchQuery: q });
  },

  setFilter: (f) => {
    set({ activeFilter: f });
  },

  getFilteredListings: () => {
    const { listings, searchQuery, activeFilter } = get();

    let filtered = [...listings];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (l) =>
          l.title.toLowerCase().includes(q) ||
          l.description.toLowerCase().includes(q) ||
          l.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    if (activeFilter === 'files') {
      filtered = filtered.filter((l) => l.item_type === 'file');
    }

    if (activeFilter === 'newest') {
      filtered.sort((a, b) => b.created_at - a.created_at);
    } else if (activeFilter === 'trending') {
      filtered.sort((a, b) => (b.created_at - a.created_at) || (a.hop_count - b.hop_count));
    } else if (activeFilter === 'nearby') {
      filtered.sort((a, b) => a.hop_count - b.hop_count);
    }

    return filtered;
  },
}));
