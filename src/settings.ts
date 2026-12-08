import { App, PluginSettingTab, Setting } from 'obsidian';
import CitationManagerPlugin from './main.js';

/** The settings this plugin saves. */
export interface CitationManagerSettings {
	/** An example text setting. */
	bibliography: string;
	outputDir: string;
	autofocus: boolean;
}

/** The value of each setting until the user changes it. */
export const DEFAULT_SETTINGS: CitationManagerSettings = {
	bibliography: '',
	outputDir: '/',
	autofocus: true,
};

/** The plugin's tab in the Obsidian settings window. */
export class SampleSettingTab extends PluginSettingTab {
	plugin: CitationManagerPlugin;

	constructor(app: App, plugin: CitationManagerPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		throw new Error('Method not implemented.');
	}

	getSettingDefinitions() {
		return [
			{
				name: 'Bibliography File',
				desc: "path to the .bib bibliography file",
				control: {
					type: 'file',
					key: 'bibliography',
					validate: (value: string) => value.trim().endsWith('.bib') ? undefined : 'must be a .bib file',
				}
			},
			// {
			// 	name: 'Template file',
			// 	desc: "path to the .md template file",
			// 	control: {
			// 		type: 'file',
			// 		key: 'template',
			// 		validate: (value: string) => value.trim().endsWith('.md') ? undefined : 'must be a .md file',
			// 	},
			// },
			{
  				name: 'Litterature Notes Folder',
				desc: "folder in wich the litterature notes will be stored",
  				control: { 
					type: 'folder', 
					key: 'outputDir', 
					includeRoot: true,
					defaultValue: '/',
				},
			},
			{
				name: 'Autofocus Note',
				desc: "should the opened notes be automatically focused",
				control: {
					type: 'toggle',
					key: 'autofocus',
					defaultValue: true,
				}
			}
		]
	}
}
