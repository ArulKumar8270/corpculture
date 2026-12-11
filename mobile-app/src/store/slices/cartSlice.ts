import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { getCartItemLineTotal } from '../../utils/orderAmountUtil';

interface CartItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  image?: string;
  images?: Array<{ url: string }>;
  discountPrice?: number;
  priceRange?: Array<{
    from: string;
    to: string;
    price: string;
    commission?: string;
    companyId?: string;
    companyName?: string;
    isDefault?: boolean;
  }>;
  deliveryCharge?: number;
  isInstalation?: boolean;
  installationCost?: number;
  sendInvoice?: boolean;
  brandName?: string;
  stock?: number;
  gstType?: any;
  gstPercentage?: number;
  pricingCompanyId?: string;
}

interface CartState {
  items: CartItem[];
  saveLaterItems: CartItem[];
  total: number;
}

const initialState: CartState = {
  items: [],
  saveLaterItems: [],
  total: 0,
};

const recalculateTotal = (items: CartItem[]) =>
  items.reduce((sum, item) => sum + getCartItemLineTotal(item), 0);

const cartSlice = createSlice({
  name: 'cart',
  initialState,
  reducers: {
    addToCart: (state, action: PayloadAction<CartItem>) => {
      const existingItem = state.items.find(
        (item) => item.productId === action.payload.productId
      );
      if (existingItem) {
        existingItem.quantity += action.payload.quantity;
        if (action.payload.gstType != null) existingItem.gstType = action.payload.gstType;
        if (action.payload.priceRange != null) existingItem.priceRange = action.payload.priceRange;
        if (action.payload.pricingCompanyId != null) {
          existingItem.pricingCompanyId = action.payload.pricingCompanyId;
        }
      } else {
        state.items.push(action.payload);
      }
      state.total = recalculateTotal(state.items);
    },
    removeFromCart: (state, action: PayloadAction<string>) => {
      state.items = state.items.filter(
        (item) => item.productId !== action.payload
      );
      state.total = recalculateTotal(state.items);
    },
    updateQuantity: (
      state,
      action: PayloadAction<{ productId: string; quantity: number }>
    ) => {
      const item = state.items.find(
        (item) => item.productId === action.payload.productId
      );
      if (item) {
        item.quantity = action.payload.quantity;
      }
      state.total = recalculateTotal(state.items);
    },
    clearCart: (state) => {
      state.items = [];
      state.total = 0;
    },
    addToSaveLater: (state, action: PayloadAction<CartItem>) => {
      state.items = state.items.filter(
        (item) => item.productId !== action.payload.productId
      );
      const existingItem = state.saveLaterItems.find(
        (item) => item.productId === action.payload.productId
      );
      if (!existingItem) {
        state.saveLaterItems.push(action.payload);
      }
      state.total = recalculateTotal(state.items);
    },
    removeFromSaveLater: (state, action: PayloadAction<string>) => {
      state.saveLaterItems = state.saveLaterItems.filter(
        (item) => item.productId !== action.payload
      );
    },
    moveToCart: (state, action: PayloadAction<CartItem>) => {
      state.saveLaterItems = state.saveLaterItems.filter(
        (item) => item.productId !== action.payload.productId
      );
      const existingItem = state.items.find(
        (item) => item.productId === action.payload.productId
      );
      if (existingItem) {
        existingItem.quantity += action.payload.quantity;
      } else {
        state.items.push(action.payload);
      }
      state.total = recalculateTotal(state.items);
    },
    updateCartItem: (
      state,
      action: PayloadAction<{
        productId: string;
        updates: Partial<CartItem>;
      }>
    ) => {
      const item = state.items.find(
        (item) => item.productId === action.payload.productId
      );
      if (item) {
        Object.assign(item, action.payload.updates);
        state.total = recalculateTotal(state.items);
      }
    },
  },
});

export const {
  addToCart,
  removeFromCart,
  updateQuantity,
  clearCart,
  addToSaveLater,
  removeFromSaveLater,
  moveToCart,
  updateCartItem,
} = cartSlice.actions;
export default cartSlice.reducer;
