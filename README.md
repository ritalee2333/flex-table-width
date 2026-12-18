# Flex Table Width

[简体中文](./README.zh-CN.md)

Freely resize column widths and overall table width for Obsidian’s native Markdown tables.

By default, Obsidian leaves Markdown table column sizing entirely to the browser—short columns like dates or status labels often wrap awkwardly while wider columns waste space or get crushed. **Flex Table Width** lets you drag column dividers directly in **Live Preview** and **Reading view** on desktop, while keeping your Markdown source completely untouched.

![Drag dividers to resize columns, double-click to fit content, and expand the table width](./assets/demo-en.gif)

## Thoughtful layout behavior

Instead of blindly widening one column at the expense of its immediate neighbor, the plugin manages space across the table to keep layouts clean:

- **Borrows spare room from columns to the right**: Widening a column scans all columns to its right—taking unused whitespace first (without adding line wraps), then borrowing from columns where wrapping won’t increase the row height, before compressing tighter columns.
- **Protects columns you’ve already adjusted**: Once you manually drag or auto-fit a column, its width is protected. Subsequent adjustments to other columns or to the overall table width are absorbed by untouched automatic columns first.
- **Stays within the note & survives narrow panes**: Tables stay bounded within the available note width rather than overflowing horizontally. If you temporarily narrow a split pane or window, the table shrinks to fit and restores your saved widths once room returns.
- **Zero Markdown pollution, 100% local**: No HTML tags or comments are written into your `.md` files. All layout data is stored locally in the plugin’s `data.json` (with no network requests) and automatically follows notes and folders when renamed or moved inside Obsidian.

## How to use

- **Resize a column**: Drag a column divider. **Double-click a divider** to fit the column on its left to its contents (it stays fitted as cell text changes).
- **Resize the whole table**: Drag the rightmost edge of the table. **Double-click the rightmost edge** to expand the table to the full available note width.
- **Reset or cancel**: **Right-click a divider** to reset that column or the entire table to default widths. Press **Esc** while dragging to cancel.

## Compatibility & notes

- **Platform & views**: **Desktop only**. Works in **Live Preview** and **Reading view**, syncing live across split panes showing the same note.
- **Supported tables**: Standard Markdown tables in notes. Does not apply to Source mode, Bases, or complex HTML tables with merged cells (`colspan` / `rowspan`) or nested tables.
- **How tables are matched**: Saved widths are keyed by file path and header text. Editing body cells or adding paragraphs above a table preserves its layout; editing header text or adding/removing columns resets the match so the table returns to default sizing until resized again.

## Installation

### From Community plugins

Open **Settings → Community plugins** in Obsidian, turn off Restricted mode if needed, select **Browse**, search for **Flex Table Width**, and click **Install** then **Enable**.

### Manual installation

Download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub release into `<vault>/.obsidian/plugins/flex-table-width/`. Reload Obsidian and enable **Flex Table Width** under **Settings → Community plugins**.

## Releases for maintainers

Update the version in `manifest.json`, `package.json` and `package-lock.json`. Push a new matching `X.Y.Z` tag without a `v` prefix to run checks, build, attest all three files and publish the release. Branch pushes do not publish.

## License

[MIT](./LICENSE)
