import type { PluginOption, UserConfig } from 'vite';
import atlas from '../vite.config.ts';
import { INSTALL_PLUGIN, installPlugin } from '../install/plugin.ts';

const isInstallPlugin = (plugin: PluginOption) =>
  typeof plugin === 'object' && plugin !== null && 'name' in plugin && plugin.name === INSTALL_PLUGIN;

/** The atlas's own build with the switch AGENTS.md "Kill-switch" tells the operator to set. */
export default {
  ...atlas,
  plugins: [...(atlas.plugins ?? []).filter((plugin) => !isInstallPlugin(plugin)), installPlugin({ killSwitch: true })],
} satisfies UserConfig;
