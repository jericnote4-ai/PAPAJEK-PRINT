import { BluetoothSettings } from '../types/rushId';

export const DEFAULT_BLUETOOTH_SETTINGS: BluetoothSettings = {
  deviceName: '',
  receiveFolder: '',
  autoLaunchFsquirt: true,
  autoImportReceived: true,
};

export function sanitizeClientBluetoothSettings(raw: unknown): BluetoothSettings {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    deviceName:
      typeof obj.deviceName === 'string'
        ? obj.deviceName.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 64)
        : '',
    receiveFolder:
      typeof obj.receiveFolder === 'string'
        ? obj.receiveFolder.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 260)
        : '',
    autoLaunchFsquirt:
      typeof obj.autoLaunchFsquirt === 'boolean' ? obj.autoLaunchFsquirt : true,
    autoImportReceived:
      typeof obj.autoImportReceived === 'boolean' ? obj.autoImportReceived : true,
  };
}
