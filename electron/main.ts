import { app, BrowserWindow, ipcMain, shell } from 'electron';
import http from 'node:http';
import path from 'node:path';
import { HorlogDatabase } from '../server/db.js';
import { createApiServer } from '../server/app.js';

const isDev = process.env.HORLOG_DEV === '1';
const API_PORT = Number(process.env.HORLOG_PORT ?? 3456);

let mainWindow: BrowserWindow | null = null;
let apiServer: http.Server | null = null;
let db: HorlogDatabase | null = null;

async function startEmbeddedApiIfNeeded(): Promise<void> {
  // In dev mode (`npm run dev`), the standalone API server may already be running on API_PORT.
  const alreadyRunning = await new Promise<boolean>((resolve) => {
    const req = http.get(`http://127.0.0.1:${API_PORT}/api/health`, (res) => {
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(500, () => {
      req.destroy();
      resolve(false);
    });
  });

  if (alreadyRunning) return;

  const dbPath = path.join(app.getPath('userData'), 'horlog.sqlite');
  db = await HorlogDatabase.open(dbPath);
  apiServer = createApiServer(db, path.join(__dirname, '../dist'), app.getVersion());

  await new Promise<void>((resolve, reject) => {
    apiServer!.once('error', reject);
    apiServer!.listen(API_PORT, '127.0.0.1', () => resolve());
  });
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: 'Horlog',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    backgroundColor: '#020617',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  ipcMain.handle('horlog:open-external', async (_event, url: string) => {
    if (typeof url === 'string' && /^https:\/\//i.test(url)) {
      await shell.openExternal(url);
    }
  });

  await startEmbeddedApiIfNeeded();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  apiServer?.close();
  db?.close();
});
