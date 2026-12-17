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

// basic fields that we expect to find in most entries.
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

export interface Property {
	key:string;
	value: string|string[]; 
}

// Remember to rename these classes and interfaces!

/**
 * The plugin's entry point. Obsidian creates one instance of this class
 * when the plugin is enabled and calls {@link CitationManagerPlugin.onload}.
 */
export default class CitationManagerPlugin extends Plugin {
	/** The current settings, loaded in {@link CitationManagerPlugin.onload}. */
	settings!: CitationManagerSettings;

	async selectCitation():Promise<BibEntry|null> {
		const list = await this.parseAllEntries();
		if (list === null) {
			new Notice("Unable to load bibliography file, please update the path in the settings.");
			return null;
		}
		return new Promise((resolve) => {
			new CitationPickerModal(this.app, resolve, list).open();
		});;
	}

	async selectProperty(citationKey:string, ignoreAll:string[] = []):Promise<Property|null> {
		let list = await this.parseOneEntry(citationKey);
		if (list === null) {
			new Notice("Unable to find the entry in the bibliography file.");
			return null;
		}
		list = (list.filter(e => !(ignoreAll.contains(e.key))))
		if (list.length === 0) {
			new Notice("No other properties to add.")
			return null;
		}

		return new Promise((resolve) => {
			new PropertyPickerModal(this.app, resolve, list).open();
		});;
	}

	async createLiteratureNoteFromEntry(entry:BibEntry): Promise<TFile> {
		let content = `## ${entry.title}\n`;
		if (entry.abstract !== undefined) {
			content += `\n> **Abstract**: ${entry.abstract}\n\n`
		}
		const file = await this.app.vault.create(`${this.settings.outputDir}${this.settings.outputDir.endsWith('/') ? '' : '/'}${entry.label}.md`, content);
		await this.app.fileManager.processFrontMatter(file, (fm) => {
			fm.title = entry.title;
			fm.authors = entry.authors;
			if (entry.date !== undefined) {
				fm.date = entry.date;
			}
			if (entry.doi !== undefined) {
				fm.doi = entry.doi;
			}
			if (entry.url !== undefined) {
				fm.url = entry.url;
			}
			if (entry.keywords !== undefined) {
				fm.keywords = entry.keywords;
			}
			fm.tags = ["literature-note"];
			if (this.settings.includeEmptyFileProp) {
				fm.file = '';
			}
		})
		new Notice(`file created: ${file.path}`)
		return file
	}

	async openLiteratureNoteCommand() {
		let selection = await this.selectCitation()
		if (selection === null) {
			return;
		}
		let file = this.app.vault.getMarkdownFiles().find(e => e.basename === selection.label)
		if (file === undefined) {
			file = await this.createLiteratureNoteFromEntry(selection)
		}
		let leaf = this.app.workspace.getLeaf('tab')
		await leaf.openFile(file);
		if (this.settings.autofocus) {
			this.app.workspace.setActiveLeaf(leaf, {focus: true});
		}
	}

	async citeLiteratureNoteCommand() {
		let current_file = this.app.workspace.getActiveFile()
		if (current_file === null || current_file.extension !== 'md') {
			new Notice("No markdown file opened")
			return;
		}

		let selection = await this.selectCitation()
		if (selection === null) {
			return;
		}
		let file = this.app.vault.getMarkdownFiles().find(e => e.basename === selection.label)
		if (file === undefined) {
			file = await this.createLiteratureNoteFromEntry(selection)
		}

		if (this.settings.openNoteWhenCiting) {
			let leaf = this.app.workspace.getLeaf('tab')
			await leaf.openFile(file);
		}

		const selected_text = this.app.workspace.activeEditor?.editor?.getSelection()
		let markdown_link = ''
		if (selected_text !== undefined && selected_text !== "") {
			markdown_link = this.app.fileManager.generateMarkdownLink(file, (current_file.parent !== null) ? current_file.parent?.path : '/', "", selected_text)
		} else {
			markdown_link = this.app.fileManager.generateMarkdownLink(file, (current_file.parent !== null) ? current_file.parent?.path : '/')
		}

		const what_happened = this.app.workspace.activeEditor?.editor?.replaceSelection(markdown_link)
	}

	async addEntryPropertyCommand() {
		const current_file = this.app.workspace.getActiveFile();
		if (current_file === null || current_file.extension !== 'md') {
			new Notice("No markdown file opened")
			return;
		}
		let frontmatter:string[] = [ ]

		if (! this.settings.allowPropertyOverride) {
			frontmatter = Object.keys(this.app.metadataCache.getFileCache(current_file)?.frontmatter ?? {})
			.map(e => {switch(e) {
				case 'authors':
					return 'author'
					default:
						return e;
				}})
		}
		
		const selection = await this.selectProperty(current_file.basename.replace('@', ''), frontmatter)
		if (selection === null) {
			return;
		}

		if (selection.key === 'author') {
			selection.key = 'authors';
		}

		await this.app.fileManager.processFrontMatter(current_file, (fm) => {
			fm[selection.key] = selection.value;
		});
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

		this.addCommand({
			id: 'cite-literature-note',
			name: 'Cite Literature Note',
			callback: async () => {
				await this.citeLiteratureNoteCommand();
			},
		});

		this.addCommand({
			id: 'add-entry-property',
			name: 'Add Entry Property',
			callback: async () => {
				await this.addEntryPropertyCommand()
			}
		})

		this.addRibbonIcon("scroll", "Open Literature Note", async (evt)=> {
			await this.openLiteratureNoteCommand();
		});

		
		this.addRibbonIcon("bug", "Debug", async (evt)=> {
			await this.addEntryPropertyCommand();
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

	async getBibliographyFileContent():Promise<string|null> {
		const file = this.app.vault.getFileByPath(this.settings.bibliography);
		if (!(file instanceof TFile)) {
			console.error(`this path aint good boss: ${this.settings.bibliography}`);
			return null;
		}
		return this.app.vault.cachedRead(file);
	}

	async parseAllEntries():Promise<BibEntry[] | null> {
		const text = await this.getBibliographyFileContent()
		if (text === null) {
			return null;
		}
		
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
			title = title !== undefined ? title.split('=')[1]?.replaceAll(/{|}/gm, '').trim() : undefined;
			if (title === undefined) {
				return;
			}
			if (title.endsWith(',')) {
				title = title.substring(0, title.length-1);
			}
			newEntry.title = title

			let authors = item.find(e => e?.startsWith("author ="));
			let authors_list = authors !== undefined ? authors.replaceAll("author =", '').replaceAll(/{|}/gm, '').split(' and ').map(e => e.trim()) : undefined;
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
			newEntry.abstract = abstract !== undefined ? abstract.split('=')[1]?.replaceAll(/{|}/gm, '').replaceAll(/,$/gm, '').trim(): undefined;
			
			let date = item.find(e => e?.startsWith('date ='));
			newEntry.date = date !== undefined ? date.split('=')[1]?.replaceAll(/{|}/gm, '').replaceAll(/,$/gm, '').trim(): undefined;
			
			let doi = item.find(e => e?.startsWith('doi ='));
			newEntry.doi = doi !== undefined ? doi.split('=')[1]?.replaceAll(/{|}/gm, '').replaceAll(/,$/gm, '').trim(): undefined;
			
			let url = item.find(e => e?.startsWith('url ='));
			newEntry.url = url !== undefined ? url.split('=')[1]?.replaceAll(/{|}/gm, '').replaceAll(/,$/gm, '').trim(): undefined;
			
			let keywords = item.find(e => e?.startsWith('keywords ='));
			newEntry.keywords = keywords !== undefined ? keywords.split('=')[1]?.replaceAll(/{|}/gm, '').replaceAll(/,$/gm, '').split(',').map(e => e.trim()): undefined; 
			
			entries.push(newEntry)
		});
		return entries;
	}

	async parseOneEntry(key:string): Promise<Property[]|null> {
		const text = await this.getBibliographyFileContent();
		if (text === null) {
			return null;
		}
		const entry= text.split('@').find((e) => e.contains(key))
		if (entry === undefined) {
			return null;
		}

		return entry.split("\n").map(e => e.split("=").map(a => a.replaceAll(/{|}/gm, '').replaceAll(/,$/gm, '').trim())).filter(e => e.length > 1).map(e => ({key: e[0] === undefined ? "undefined" : e[0], value: e[1] === undefined ? "undefined" :  e[1]}));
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

export class PropertyPickerModal extends FuzzySuggestModal<Property> {
	private resolve: (val:Property|null) => void;
	private properties: Property[];
	private selected:boolean = false;

	constructor(app:App, resolve:(val:Property|null)=>void, properties:Property[]) {
		super(app);
		this.setPlaceholder("Select an entry property...")
		this.resolve = resolve;
		this.properties = properties;
	}

	getItems(): Property[] {
		return this.properties;
	}
	
	getItemText(item: Property): string {
		// will match on label, title & author
		return `${item.key}*${item.value}`
	}

	renderSuggestion(match: FuzzyMatch<Property>, el: HTMLElement): void {
		const keyEl = el.createDiv();
		renderResults(keyEl, match.item.key, match.match);

		const valueEl = el.createEl('small');
		let offset = -(match.item.key.length + 1);
		renderResults(valueEl, String(match.item.value), match.match, offset);
	}

	selectSuggestion(match: FuzzyMatch<Property>, evt: MouseEvent | KeyboardEvent): void {
		this.selected = true;
		super.selectSuggestion(match, evt);
	}

	onChooseItem(item: Property, evt: MouseEvent | KeyboardEvent): void {
		this.resolve(item)
	}

	onClose(): void {
		if (!this.selected) {
			this.resolve(null);
		}
	}
}