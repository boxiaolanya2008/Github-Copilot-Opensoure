import type { CommandRegistry } from '../registry';
import { pickFolder } from '../workspace/folderPicker';

export const PICK_LOCAL_FOLDER_COMMAND = 'pick_local_folder';

export function registerCommands(registry: CommandRegistry): void {
  if (registry.has(PICK_LOCAL_FOLDER_COMMAND)) return;
  registry.register(PICK_LOCAL_FOLDER_COMMAND, async (params) => {
    const title = typeof params.title === 'string' ? params.title : undefined;
    const initialPath =
      typeof params.initialPath === 'string'
        ? params.initialPath
        : typeof params.initial_path === 'string'
          ? params.initial_path
          : undefined;
    return pickFolder({ title, initialPath });
  });
}
