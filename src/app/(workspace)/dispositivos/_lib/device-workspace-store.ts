import { parseDeviceWorkspace, type DeviceWorkspace } from "./device-workspace";

const storageEventName = "instrupro:device-workspace";
const serverSnapshot = () => "";

export function createDeviceWorkspaceStore(accountId: string): {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => string;
  getServerSnapshot: () => string;
  write: (update: (workspace: DeviceWorkspace) => DeviceWorkspace) => boolean;
} {
  const key = `instrupro:devices:v1:${accountId}`;
  let memorySnapshot: string | null = null;

  function getSnapshot(): string {
    try {
      return memorySnapshot ?? window.localStorage.getItem(key) ?? "";
    } catch {
      return memorySnapshot ?? "";
    }
  }

  function subscribe(listener: () => void) {
    const onStorage = (event: StorageEvent) => {
      if (event.key === key || event.key === null) listener();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(storageEventName, listener);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(storageEventName, listener);
    };
  }

  function write(update: (workspace: DeviceWorkspace) => DeviceWorkspace) {
    const value = JSON.stringify(update(parseDeviceWorkspace(getSnapshot())));
    let persisted = false;
    try {
      window.localStorage.setItem(key, value);
      memorySnapshot = null;
      persisted = true;
    } catch {
      memorySnapshot = value;
    }
    window.dispatchEvent(new Event(storageEventName));
    return persisted;
  }

  return { subscribe, getSnapshot, getServerSnapshot: serverSnapshot, write };
}
