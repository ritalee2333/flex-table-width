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
      ? "读取或备份表格设置失败。为保留原有数据，已暂停加载 Flex Table Width。"
      : "Could not read or back up table settings. Flex Table Width was paused to preserve existing data.";
  },
  skippedInvalid(count: number) {
    return isZh()
      ? `已跳过 ${count} 条无效的表格设置记录。`
      : `Skipped ${count} invalid table settings ${count === 1 ? "record" : "records"}.`;
  },
  get saveFailed() {
    return isZh()
      ? "表格设置暂时只保存在当前窗口。请检查插件目录的写入权限。"
      : "Table settings are kept for this window only. Check write permissions for the plugin folder.";
  }
};

export const mergeText = {
  get merge() { return isZh() ? "合并单元格" : "Merge cells"; },
  get split() { return isZh() ? "拆分单元格" : "Split cells"; },
  get sort() {
    return isZh() ? "排序范围内有合并单元格，无法排序。请先拆分这些单元格。"
      : "Cannot sort a range containing merged cells. Split the cells first.";
  },
  get unsafe() {
    return isZh() ? "无法安全修改此表格，请检查选区和表格格式。" : "Cannot safely edit this table. Check the selection and table format.";
  }
};
