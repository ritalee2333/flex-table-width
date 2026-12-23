# Flex Table Width

[简体中文](./README.zh-CN.md)

**Resize columns and merge cells in Obsidian’s native Markdown tables.** Drag a divider to make room, double-click to fit the text, or group related rows under a single label.

On desktop, merge and split cells in **Live Preview**. Your layout carries over to **Reading view**, where you can still adjust widths.

## New in 0.2.0 · Merge and split cells

Two plans for Saturday? Type the day once, then merge the two cells in the **Day** column. Each activity keeps its own time and place.

![Select Saturday and the blank cell below it, right-click to merge them, then split the merged cell](./assets/merge-en.gif)

1. **Select** a rectangle of cells in Live Preview by dragging across them.
2. **Merge** by right-clicking inside the selection and choosing **Merge cells**.
3. **Split** by right-clicking the merged cell and choosing **Split cells**.

You can merge across columns, down rows, or both. Headers merge horizontally within the header row. To expand a merge, include the entire merged area in your new selection.

### What happens to the text?

**Merging edits your note.** Nonempty values move to the top-left cell, left to right and then top to bottom. The plugin separates them with `<br>` and clears the other selected cells.

| Action | First cell | Second cell |
| --- | --- | --- |
| Before merging | Coffee | Lunch |
| Merge cells | Coffee<br>Lunch | Part of the merged cell |
| Split cells | Coffee<br>Lunch | Empty |
| Undo immediately after merging | Coffee | Lunch |

**Split cells** keeps the combined text together. To put each value back where it was, use **Undo** immediately after merging.

### Working with a merged table

- **Resize** using a visible divider in any row. For example, if a heading spans two columns, drag the divider between them in the table body. Resetting widths keeps your merges.
- **Insert or delete** rows or columns inside a merge to expand or shrink it. The remaining top-left cell keeps the text. Deleting the entire range deletes its contents.
- **Sort** after splitting any merged cells in the rows being sorted. A merged header alone doesn’t prevent sorting the body.

## Resize columns and tables

![Double-click to fit the first column, drag a divider, then widen the whole table](./assets/demo-en.gif)

| Gesture | Result |
| --- | --- |
| Drag a column divider | Resize the column on its left |
| Double-click a divider | Fit the column on its left and keep fitting it as the text changes |
| Drag the right edge | Resize the whole table |
| Double-click the right edge | Fill the available note width |
| Right-click a divider | Reset one column or the whole table |
| Press Esc during a drag | Cancel the change |

When you widen a column, the plugin first uses spare room on the right. It favors columns that can shrink without making rows taller, and adjusts automatic columns before ones you’ve sized or fitted. Narrowing a pane temporarily shrinks the table. Your saved widths return when space allows.

## Compatibility and storage

- **Desktop only.** Works with native Markdown tables in Live Preview and Reading view. Source mode, Bases, nested tables and HTML tables with `colspan` or `rowspan` are outside the supported scope.
- **Local layout.** Widths and merge ranges are saved in the plugin’s `data.json`. They follow files and folders moved or renamed in Obsidian. With the plugin disabled, the note shows an ordinary Markdown table with the combined text still in the top-left cell.
- **External edits.** Matching uses the file path, header text and the order of tables with matching headers. Reordering similar tables outside Obsidian can break the match. Check the text before merging again.
- **Editor compatibility.** The merge menu and sort protection rely on Obsidian’s desktop table editor. Tested on Obsidian 1.15.1. Other plugins or external editors may bypass these controls.

<details>
<summary>Upgrading from 0.1.x and restoring settings</summary>

Back up your notes first. When upgrading from the original settings format, the plugin saves a copy of your settings as `data-v1-backup.json` in its folder.

To roll back, disable the plugin, save a copy of your current settings, restore the previous plugin files, then copy the backup to `data.json`. This restores layout settings only. Use note history or a note backup to recover earlier cell contents.

</details>

## Installation

### From Community plugins

Open **Settings → Community plugins** in Obsidian, turn off Restricted mode if needed, select **Browse**, search for **Flex Table Width**, and click **Install** then **Enable**.

### Manual installation

Download `main.js`, `manifest.json`, and `styles.css` from the [latest GitHub release](https://github.com/ritalee2333/flex-table-width/releases/latest) into `<vault>/.obsidian/plugins/flex-table-width/`. Reload Obsidian and enable **Flex Table Width** under **Settings → Community plugins**.

## Releases for maintainers

Update the version in `manifest.json`, `package.json` and `package-lock.json`. Push a new matching `X.Y.Z` tag without a `v` prefix to run checks, build, attest all three files and publish the release. Branch pushes do not publish.

## License

[MIT](./LICENSE)
