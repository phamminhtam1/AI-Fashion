import React, { useState, useEffect, useRef } from "react";
import { Plus, Trash2, ArrowUp, ArrowDown, Columns, Table as TableIcon, FileText, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export type TableData = {
  headers: string[];
  rows: string[][];
  extraText?: string;
};

export function parseTableFromHtml(html?: string | null): TableData {
  if (!html || !html.includes("<table")) {
    return {
      headers: ["Thuộc tính", "Giá trị"],
      rows: [
        ["Tên thương hiệu", "ÉLANE"],
        ["SPU", ""],
        ["Màu sắc", ""],
        ["Chất liệu", ""],
        ["Căng ra", "Căng trung bình"],
        ["Phù hợp", "Phù hợp với kích thước thật, lấy kích thước bình thường của bạn"],
        ["Độ dày", "Cơ bản"],
      ],
      extraText: html?.trim() || "",
    };
  }

  // Extract extra text outside the table
  const extraText = html.replace(/<table[\s\S]*?<\/table>/gi, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

  // Parse headers from <th> if present
  const headers: string[] = [];
  const thMatches = html.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi);
  for (const m of thMatches) {
    headers.push(m[1].replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim());
  }

  // Parse rows from <tr>
  const rows: string[][] = [];
  const trMatches = html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi);
  for (const trMatch of trMatches) {
    const trContent = trMatch[1];
    // skip tr if it contains only th
    if (trContent.includes("<th") && !trContent.includes("<td")) continue;

    const cells: string[] = [];
    const tdMatches = trContent.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi);
    for (const tdMatch of tdMatches) {
      cells.push(tdMatch[1].replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim());
    }
    if (cells.length > 0) {
      rows.push(cells);
    }
  }

  const maxCols = Math.max(headers.length, ...rows.map((r) => r.length), 2);
  const finalHeaders =
    headers.length === maxCols
      ? headers
      : maxCols === 2
        ? ["Thuộc tính", "Giá trị"]
        : Array.from({ length: maxCols }, (_, i) => `Cột ${i + 1}`);

  const finalRows = rows.map((r) => {
    const copy = [...r];
    while (copy.length < maxCols) copy.push("");
    return copy;
  });

  return {
    headers: finalHeaders,
    rows: finalRows.length > 0 ? finalRows : [["", ""]],
    extraText,
  };
}

export function serializeTableToHtml(table: TableData): string {
  if (!table.rows.length) return table.extraText || "";

  const hasCustomHeaders = table.headers.some((h) => h && h !== "Thuộc tính" && h !== "Giá trị");
  const headerHtml = hasCustomHeaders
    ? `<thead>\n<tr>\n${table.headers
      .map(
        (h) =>
          `  <th style="padding: 8px 12px; border: 1px solid #e2e8f0; background: #f8fafc; font-weight: 600; text-align: left;">${h}</th>`,
      )
      .join("\n")}\n</tr>\n</thead>\n`
    : "";

  const rowsHtml = table.rows
    .map((row) => {
      const tds = row
        .map((cell, idx) => {
          const widthStyle =
            row.length === 2
              ? idx === 0
                ? 'style="width: 25.2747%;"'
                : 'style="width: 74.5421%;"'
              : "";
          return `<td ${widthStyle}>${cell}</td>`;
        })
        .join("");
      return `<tr>${tds}</tr>`;
    })
    .join("\n");

  const tableHtml = `<table width="100%" style="font-size: 0.875rem;">\n${headerHtml}<tbody>\n${rowsHtml}\n</tbody>\n</table>`;

  if (table.extraText && table.extraText.trim()) {
    return `${tableHtml}\n<p>${table.extraText.trim()}</p>`;
  }

  return tableHtml;
}

interface ProductTableEditorProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export function ProductTableEditor({ value, onChange, className = "" }: ProductTableEditorProps) {
  const isHtmlTable = /<table[\s\S]*<\/table>/i.test(value);
  const [mode, setMode] = useState<"table" | "text">(isHtmlTable || !value ? "table" : "text");
  const [table, setTable] = useState<TableData>(() => parseTableFromHtml(value));
  const isInternalChangeRef = useRef(false);

  // Sync from external value when external value changes and wasn't triggered internally
  useEffect(() => {
    if (isInternalChangeRef.current) {
      isInternalChangeRef.current = false;
      return;
    }
    const hasTable = /<table[\s\S]*<\/table>/i.test(value);
    if (hasTable || !value) {
      setTable(parseTableFromHtml(value));
    }
  }, [value]);

  const updateTable = (newTable: TableData) => {
    setTable(newTable);
    isInternalChangeRef.current = true;
    const serialized = serializeTableToHtml(newTable);
    onChange(serialized);
  };

  const handleCellChange = (rowIndex: number, colIndex: number, text: string) => {
    const newRows = table.rows.map((row, rIdx) => {
      if (rIdx !== rowIndex) return row;
      const newRow = [...row];
      newRow[colIndex] = text;
      return newRow;
    });
    updateTable({ ...table, rows: newRows });
  };

  const handleHeaderChange = (colIndex: number, text: string) => {
    const newHeaders = [...table.headers];
    newHeaders[colIndex] = text;
    updateTable({ ...table, headers: newHeaders });
  };

  const addRow = () => {
    const emptyRow = Array(table.headers.length).fill("");
    updateTable({ ...table, rows: [...table.rows, emptyRow] });
  };

  const removeRow = (index: number) => {
    if (table.rows.length <= 1) {
      // Keep at least one row
      updateTable({ ...table, rows: [Array(table.headers.length).fill("")] });
      return;
    }
    const newRows = table.rows.filter((_, idx) => idx !== index);
    updateTable({ ...table, rows: newRows });
  };

  const moveRow = (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= table.rows.length) return;
    const newRows = [...table.rows];
    const temp = newRows[index]!;
    newRows[index] = newRows[targetIndex]!;
    newRows[targetIndex] = temp;
    updateTable({ ...table, rows: newRows });
  };

  const addColumn = () => {
    const colName = `Cột ${table.headers.length + 1}`;
    const newHeaders = [...table.headers, colName];
    const newRows = table.rows.map((r) => [...r, ""]);
    updateTable({ ...table, headers: newHeaders, rows: newRows });
  };

  const removeColumn = (colIndex: number) => {
    if (table.headers.length <= 2) return; // Keep at least 2 columns
    const newHeaders = table.headers.filter((_, idx) => idx !== colIndex);
    const newRows = table.rows.map((r) => r.filter((_, idx) => idx !== colIndex));
    updateTable({ ...table, headers: newHeaders, rows: newRows });
  };

  const handleExtraTextChange = (text: string) => {
    updateTable({ ...table, extraText: text });
  };

  const handleSwitchToText = () => {
    setMode("text");
    if (!value || isHtmlTable) {
      // Convert table to text if switching
      const plain = table.rows.map((r) => r.join(": ")).join("\n");
      onChange(plain);
    }
  };

  const handleSwitchToTable = () => {
    setMode("table");
    const parsed = parseTableFromHtml(value);
    setTable(parsed);
    onChange(serializeTableToHtml(parsed));
  };

  return (
    <div className={`space-y-3 font-sans text-sm ${className}`}>
      {/* Mode Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded">
          <button
            type="button"
            onClick={handleSwitchToTable}
            className={`flex min-h-8 items-center gap-1.5 px-2.5 py-1 text-sm font-semibold rounded transition-colors ${mode === "table" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600 hover:text-slate-900"
              }`}
          >
            <TableIcon className="size-3.5 shrink-0" />
            <span>Bảng thông số</span>
          </button>
          <button
            type="button"
            onClick={handleSwitchToText}
            className={`flex min-h-8 items-center gap-1.5 px-2.5 py-1 text-sm font-semibold rounded transition-colors ${mode === "text" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600 hover:text-slate-900"
              }`}
          >
            <FileText className="size-3.5 shrink-0" />
            <span>Văn bản tự do</span>
          </button>
        </div>

        {mode === "table" && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addColumn}
              className="border-slate-200 bg-white px-2.5 text-slate-700 hover:bg-slate-50"
            >
              <Columns />
              Thêm cột
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addRow}
              className="border-slate-200 bg-white px-2.5 text-slate-700 hover:bg-slate-50"
            >
              <Plus />
              Thêm hàng
            </Button>
          </div>
        )}
      </div>

      {mode === "text" ? (
        <div>
          <textarea
            rows={5}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Nhập mô tả sản phẩm dạng văn bản..."
            className="w-full rounded-xs border border-slate-200 bg-white p-3 text-sm font-medium text-slate-800 leading-relaxed outline-none focus:border-[#243B53] focus:ring-1 focus:ring-[#243B53] resize-none"
          />
        </div>
      ) : (
        <div className="space-y-3">
          {/* Table Container */}
          <div className="overflow-x-auto rounded-xs border border-slate-200 bg-white shadow-2xs">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  {table.headers.map((header, colIdx) => (
                    <th
                      key={colIdx}
                      className={`p-2 text-left font-semibold text-slate-700 ${colIdx === 0 && table.headers.length === 2 ? "w-[30%] sm:w-[26%]" : ""
                        }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <input
                          type="text"
                          value={header}
                          onChange={(e) => handleHeaderChange(colIdx, e.target.value)}
                          className="w-full min-w-0 border-b border-transparent bg-transparent px-1 py-0.5 text-sm font-semibold text-slate-800 outline-none hover:border-slate-300 focus:border-[#243B53]"
                          placeholder={`Cột ${colIdx + 1}`}
                        />
                        {table.headers.length > 2 && (
                          <button
                            type="button"
                            title="Xóa cột"
                            onClick={() => removeColumn(colIdx)}
                            className="text-slate-400 hover:text-rose-600 p-0.5 rounded transition-colors"
                          >
                            <X className="size-3" />
                          </button>
                        )}
                      </div>
                    </th>
                  ))}
                  <th className="w-px whitespace-nowrap p-2 text-center font-medium text-slate-500">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {table.rows.map((row, rowIdx) => (
                  <tr key={rowIdx} className="hover:bg-slate-50/70 transition-colors group">
                    {row.map((cell, colIdx) => (
                      <td
                        key={colIdx}
                        className={`p-1.5 border-r border-slate-100 last:border-r-0 ${colIdx === 0 && table.headers.length === 2 ? "font-normal text-slate-600" : "font-medium text-slate-800"
                          }`}
                      >
                        <input
                          type="text"
                          value={cell}
                          onChange={(e) => handleCellChange(rowIdx, colIdx, e.target.value)}
                          className="w-full rounded-xs border border-transparent hover:border-slate-200 focus:border-[#243B53] bg-transparent focus:bg-white px-2 py-1 text-sm outline-none transition-colors"
                          placeholder={colIdx === 0 ? "Tên thông số" : "Giá trị"}
                        />
                      </td>
                    ))}
                    <td className="p-1.5 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-0.5 opacity-60 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          title="Di chuyển lên"
                          disabled={rowIdx === 0}
                          onClick={() => moveRow(rowIdx, "up")}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20 rounded"
                        >
                          <ArrowUp className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Di chuyển xuống"
                          disabled={rowIdx === table.rows.length - 1}
                          onClick={() => moveRow(rowIdx, "down")}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20 rounded"
                        >
                          <ArrowDown className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Xóa hàng"
                          onClick={() => removeRow(rowIdx)}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Quick Add Row Button */}
          <div className="flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addRow}
              className="w-full border-dashed border-slate-300 text-slate-600 hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900"
            >
              <Plus />
              Thêm hàng mới
            </Button>
          </div>

          {/* Optional extra note */}
          <div className="pt-1">
            <details className="text-sm text-slate-500">
              <summary className="cursor-pointer hover:text-slate-700 font-medium py-1 select-none">
                + Thêm văn bản / ghi chú dưới bảng (tùy chọn)
              </summary>
              <textarea
                rows={2}
                value={table.extraText || ""}
                onChange={(e) => handleExtraTextChange(e.target.value)}
                placeholder="Nhập ghi chú hoặc mô tả bổ sung hiển thị bên dưới bảng thông số..."
                className="mt-1.5 w-full rounded-xs border border-slate-200 bg-white p-2 text-sm text-slate-800 outline-none focus:border-[#243B53]"
              />
            </details>
          </div>
        </div>
      )}
    </div>
  );
}
