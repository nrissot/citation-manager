import {
	Notice,
	Plugin,
	TFile,
	FuzzySuggestModal,
	FuzzyMatch,
	renderResults,
	App,
} from 'obsidian';
import {
	DEFAULT_SETTINGS,
	CitationManagerSettings,
	SampleSettingTab,
} from './settings.js';

export interface BibEntry {
	label:string;
	title:string;
	authors:string[];
	abstract:string|undefined;
	date:string|undefined;
	doi:string|undefined;
	url:string|undefined;
	keywords:string[]|undefined;
}

// GLOBAL VARIABLES
let ALL_ENTRIES:BibEntry[] = [ ];

// Remember to rename these classes and interfaces!

/**
 * The plugin's entry point. Obsidian creates one instance of this class
 * when the plugin is enabled and calls {@link CitationManagerPlugin.onload}.
 */
export default class CitationManagerPlugin extends Plugin {
	/** The current settings, loaded in {@link CitationManagerPlugin.onload}. */
	settings!: CitationManagerSettings;

	async openCitationPickerModal(entries:BibEntry[]):Promise<BibEntry|null> {
		return new Promise((resolve) => {
			new CitationPickerModal(this.app, resolve, entries).open();
		});
	}

	async selectCitation():Promise<BibEntry|null> {
		const list = await this.parseBib();
		if (list === null) {
			new Notice("Unable to load bibliography file, please update the path in the settings.");
			return null;
		}
		ALL_ENTRIES = list;
		return this.openCitationPickerModal(ALL_ENTRIES);
	}

	async openLiteratureNoteCommand() {
		let selection = await this.selectCitation()
		if (selection === null) {
			return;
		}
		let file = this.app.vault.getMarkdownFiles().find(e => e.basename === selection.label)
		if (file === undefined) {
			// create note
			let content = `## ${selection.title}\n`;
			if (selection.abstract !== undefined) {
				content += `\n> **Abstract**: ${selection.abstract}\n\n`
			}
			file = await this.app.vault.create(`${this.settings.outputDir}${this.settings.outputDir.endsWith('/') ? '' : '/'}${selection.label}.md`, content);
			await this.app.fileManager.processFrontMatter(file, (fm) => {
				fm.title = selection.title;
				fm.authors = selection.authors;
				if (selection.date !== undefined) {
					fm.plublication_date = selection.date;
				}
				if (selection.doi !== undefined) {
					fm.doi = selection.doi;
				}
				if (selection.url !== undefined) {
					fm.url = selection.url;
				}
				if (selection.keywords !== undefined) {
					fm.keywords = selection.keywords;
				}
				fm.tags = ["literature-note"]
			})
		}
		let leaf = this.app.workspace.getLeaf('tab')
		await leaf.openFile(file);
		if (this.settings.autofocus) {
			this.app.workspace.setActiveLeaf(leaf, {focus: true});
		}
	}

	/**
	 * Called when the plugin is enabled. Register commands, views and
	 * event handlers here, so Obsidian can remove them when the plugin
	 * is disabled.
	 */
	async onload() {
		await this.loadSettings();

		this.addCommand({
			id: 'open-literature-note',
			name: 'Open Literature Note',
			callback: async () => {
				await this.openLiteratureNoteCommand();
			},
		});

		this.addRibbonIcon("scroll", "Open Literature Note", async (evt)=> {
			await this.openLiteratureNoteCommand();
		});
		

		// This adds a settings tab so the user can configure various aspects of the plugin
		this.addSettingTab(new SampleSettingTab(this.app, this));
	}

	/**
	 * Called when the plugin is disabled. Anything registered with the
	 * `register*` helpers is cleaned up automatically.
	 */
	onunload() {}

	/**
	 * Loads the saved settings, filling in a default for every value that
	 * has not been saved yet.
	 */
	async loadSettings() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			(await this.loadData()) as Partial<CitationManagerSettings>,
		);
	}

	/** Saves the current settings to the plugin's `data.json`. */
	async saveSettings() {
		await this.saveData(this.settings);
	}

	async parseBib():Promise<BibEntry[] | null> {
		const file = this.app.vault.getFileByPath(this.settings.bibliography);
		if (!(file instanceof TFile)) {
			console.error(`this path aint good boss: ${this.settings.bibliography}`);
			return null;
		}

		const text = await this.app.vault.cachedRead(file);
		const items = text.split("@").filter(l => l!=="").map(e => e.trim().split('\n').map(e => e.trim()).filter(e => e !== "}").map(e => e.contains("=") ? e : e.split("{")[1]))
		const entries:BibEntry[] = [ ];
		items.forEach(item => {
			if (item[0] === undefined) {
				return;
			} 
			let newEntry:BibEntry = {
				label: "",
				title: "",
				authors: [ ],
				abstract: undefined,
				date: undefined,
				doi: undefined,
				url: undefined,
				keywords: undefined
			};
			newEntry.label = '@' + item[0].replaceAll(',', '').trim();
			let title = item.find(e => e?.startsWith("title ="));
			title = title !== undefined ? title.split('=')[1]?.replaceAll('{', '').replaceAll('}', '').trim() : undefined;
			if (title === undefined) {
				return;
			}
			if (title.endsWith(',')) {
				title = title.substring(0, title.length-1);
			}
			newEntry.title = title

			let authors = item.find(e => e?.startsWith("author ="));
			let authors_list = authors !== undefined ? authors.replaceAll("author =", '').replaceAll('{', '').replaceAll('}', '').split(' and ').map(e => e.trim()) : undefined;
			if (authors_list === undefined) {
				return;
			}
			authors_list = authors_list.map((e) => {
				if (e.contains(',')) {
					let split = e.split(',');
					return `${split[1]?.trim()} ${split[0]?.trim()}`
				} else {
					return e
				}
			})
			
			newEntry.authors = authors_list

			let abstract = item.find(e => e?.startsWith('abstract ='));
			newEntry.abstract = abstract !== undefined ? abstract.split('=')[1]?.replaceAll('}', '').replaceAll('{', '').trim(): undefined;
			
			let date = item.find(e => e?.startsWith('date ='));
			newEntry.date = date !== undefined ? date.split('=')[1]?.replaceAll('}', '').replaceAll('{', '').trim(): undefined;
			
			let doi = item.find(e => e?.startsWith('doi ='));
			newEntry.doi = doi !== undefined ? doi.split('=')[1]?.replaceAll('}', '').replaceAll('{', '').trim(): undefined;
			
			let url = item.find(e => e?.startsWith('url ='));
			newEntry.url = url !== undefined ? url.split('=')[1]?.replaceAll('}', '').replaceAll('{', '').trim(): undefined;
			
			let keywords = item.find(e => e?.startsWith('keywords ='));
			newEntry.keywords = keywords !== undefined ? keywords.split('=')[1]?.replaceAll('}', '').replaceAll('{', '').split(',').map(e => e.trim()): undefined; 
			
			entries.push(newEntry)
		});
		return entries;
	}
}

export class CitationPickerModal extends FuzzySuggestModal<BibEntry> {
	private resolve: (val:BibEntry|null) => void;
	private entries: BibEntry[];
	private selected:boolean = false;

	constructor(app:App, resolve:(val:BibEntry|null)=>void, entries:BibEntry[]) {
		super(app);
		this.setPlaceholder("Search a bibliography entry...")
		this.resolve = resolve;
		this.entries = entries;
	}
	
	getItems(): BibEntry[] {
		return this.entries;
	}
	
	getItemText(item: BibEntry): string {
		// will match on label, title & author
		return `${item.label}*${item.authors}*${item.title}`
	}

	renderSuggestion(match: FuzzyMatch<BibEntry>, el: HTMLElement): void {
		const labelEl = el.createDiv();
		renderResults(labelEl, match.item.label, match.match);

		const titleEl = el.createEl('small');
		// width of the  '|' char used as a separator in the text repr
		//                                     ↓
		let offset = -(match.item.label.length + String(match.item.authors).length +2);
		renderResults(titleEl, match.item.title, match.match, offset);
	}

	selectSuggestion(match: FuzzyMatch<BibEntry>, evt: MouseEvent | KeyboardEvent): void {
		this.selected = true;
		super.selectSuggestion(match, evt);
	}

	onChooseItem(item: BibEntry, evt: MouseEvent | KeyboardEvent): void {
		this.resolve(item)
	}

	onClose(): void {
		if (!this.selected) {
			this.resolve(null);
		}
	}
		
}
