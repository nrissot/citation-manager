import { App, PluginSettingTab, Setting } from 'obsidian';
import CitationManagerPlugin from './main.js';

/** The settings this plugin saves. */
export interface CitationManagerSettings {
	/** An example text setting. */
	bibliography: string;
	outputDir: string;
	autofocus: boolean;
	includeEmptyFileProp: boolean;
	allowPropertyOverride: boolean;
	openNoteWhenCiting:boolean;
}

/** The value of each setting until the user changes it. */
export const DEFAULT_SETTINGS: CitationManagerSettings = {
	bibliography: '',
	outputDir: '/',
	autofocus: true,
	includeEmptyFileProp: true,
	allowPropertyOverride: false,
	openNoteWhenCiting: false,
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
			{
  				name: 'Litterature Notes Folder',
				desc: "folder in wich the litterature notes will be stored",
  				control: { 
					type: 'folder', 
					key: 'outputDir', 
					includeRoot: true,
					defaultValue: DEFAULT_SETTINGS.outputDir,
				},
			},
			{
				name: 'Autofocus Note',
				desc: "should the opened notes be automatically focused",
				control: {
					type: 'toggle',
					key: 'autofocus',
					defaultValue: DEFAULT_SETTINGS.autofocus,
				}
			},			
			{
				name: 'Include an Empty File Property',
				desc: 'should the created literature notes include an empty file property in the frontmatter',
				control: {
					type: 'toggle',
					key: 'includeEmptyFileProp',
					defaultValue: DEFAULT_SETTINGS.includeEmptyFileProp,
				}
			},
			{
				name: 'Allow Property Override',
				desc: 'should the Add Entry Property command be able to override frontmatter properties',
				control: {
					type: 'toggle',
					key: 'allowPropertyOverride',
					defaultValue: DEFAULT_SETTINGS.allowPropertyOverride,
				}
			},
			{
				name: 'Open Note when Citing',
				desc: 'should the Cite Literature Note command open the cited note in the background',
				control: {
					type: 'toggle',
					key: 'openNoteWhenCiting',
					defaultValue: DEFAULT_SETTINGS.openNoteWhenCiting,
				}
			}
		]
	}
}
