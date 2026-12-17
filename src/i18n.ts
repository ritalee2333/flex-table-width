import { getLanguage } from "obsidian";

function isZh(): boolean {
  return getLanguage()?.toLowerCase().startsWith("zh") ?? false;
}

export const t = {
  get resetColumn() {
    return isZh() ? "恢复本列自动宽度" : "Reset column width";
  },
  get resetTable() {
    return isZh() ? "恢复整张表的默认宽度" : "Reset table width";
  },
  get loadFailed() {
    return isZh()
      ? "读取列宽记录失败。为保留原有数据，已暂停加载 Flex Table Width。"
      : "Could not read saved table widths. Flex Table Width was paused to preserve existing data.";
  },
  skippedInvalid(count: number) {
    return isZh()
      ? `已跳过 ${count} 条无效的表格列宽记录。`
      : `Skipped ${count} invalid table width ${count === 1 ? "record" : "records"}.`;
  },
  get saveFailed() {
    return isZh()
      ? "列宽暂时只保存在当前窗口。请检查插件目录的写入权限。"
      : "Table widths are kept for this window only. Check write permissions for the plugin folder.";
  }
};
