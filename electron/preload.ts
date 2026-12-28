import { contextBridge } from 'electron';

contextBridge.exposeInMainWorld('horlogDesktop', {
  platform: process.platform,
  apiBaseUrl: `http://127.0.0.1:${process.env.HORLOG_PORT ?? '3456'}`,
});
