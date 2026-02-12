import { configureStore } from '@reduxjs/toolkit';
import projectReducer from './projectSlice';
import assetReducer from './assetSlice';

export const store = configureStore({
  reducer: {
    projects: projectReducer,
    assets: assetReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
