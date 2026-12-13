const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopApp', {
  isDesktop: true,
  platform: process.platform,
  minimize: () => ipcRenderer.send('window-minimize'),
  toggleMaximize: () => ipcRenderer.send('window-toggle-maximize'),
  close: () => ipcRenderer.send('window-close'),
  getPrinters: () => ipcRenderer.invoke('get-printers'),
  printWithSettings: (options) => ipcRenderer.invoke('print-with-settings', options),
  openPrinterPreferences: (printerName) =>
    ipcRenderer.invoke('open-printer-preferences', printerName),
  pickBluetoothFolder: () => ipcRenderer.invoke('pick-bluetooth-folder'),
});
