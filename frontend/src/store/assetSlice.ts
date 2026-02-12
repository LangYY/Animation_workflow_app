import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import type { Asset } from '../types';
import * as api from '../services/api';

interface AssetState {
  list: Asset[];
  loading: boolean;
  error: string | null;
}

const initialState: AssetState = {
  list: [],
  loading: false,
  error: null,
};

export const fetchAssets = createAsyncThunk(
  'assets/fetchAssets',
  async (filters?: { type?: string; projectId?: string }) => {
    return await api.getAssets(filters);
  },
);

export const uploadAsset = createAsyncThunk(
  'assets/uploadAsset',
  async (formData: FormData) => {
    return await api.uploadAsset(formData);
  },
);

export const deleteAsset = createAsyncThunk(
  'assets/deleteAsset',
  async (id: string) => {
    await api.deleteAsset(id);
    return id;
  },
);

const assetSlice = createSlice({
  name: 'assets',
  initialState,
  reducers: {
    clearAssetError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    // fetchAssets
    builder
      .addCase(fetchAssets.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchAssets.fulfilled, (state, action) => {
        state.loading = false;
        state.list = action.payload;
      })
      .addCase(fetchAssets.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || '获取素材列表失败';
      });

    // uploadAsset
    builder
      .addCase(uploadAsset.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(uploadAsset.fulfilled, (state, action) => {
        state.loading = false;
        state.list.push(action.payload);
      })
      .addCase(uploadAsset.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || '上传素材失败';
      });

    // deleteAsset
    builder
      .addCase(deleteAsset.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(deleteAsset.fulfilled, (state, action) => {
        state.loading = false;
        state.list = state.list.filter((a) => a.id !== action.payload);
      })
      .addCase(deleteAsset.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || '删除素材失败';
      });
  },
});

export const { clearAssetError } = assetSlice.actions;
export default assetSlice.reducer;
