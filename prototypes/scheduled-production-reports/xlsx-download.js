(function (root) {
  "use strict";

  const encoder = new TextEncoder();
  const xml = (text) => String(text ?? "").replace(/[<>&"']/g, (char) =>
    ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[char]);
  const envelope = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const spreadsheet = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const packageRels = "http://schemas.openxmlformats.org/package/2006/relationships";
  const officeRels = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

  function crc32(bytes) {
    let value = 0xffffffff;
    for (const byte of bytes) {
      value ^= byte;
      for (let index = 0; index < 8; index += 1) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
    }
    return (value ^ 0xffffffff) >>> 0;
  }

  // XLSX is an Open Packaging Convention ZIP. Use stored entries for small local reports.
  function zip(files) {
    const sections = [];
    const directory = [];
    let offset = 0;
    let directorySize = 0;
    for (const [path, content] of files) {
      const name = encoder.encode(path);
      const bytes = encoder.encode(envelope + content);
      const crc = crc32(bytes);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(12, 33, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, bytes.length, true);
      local.setUint32(22, bytes.length, true);
      local.setUint16(26, name.length, true);
      const central = new DataView(new ArrayBuffer(46));
      central.setUint32(0, 0x02014b50, true);
      central.setUint16(4, 20, true);
      central.setUint16(6, 20, true);
      central.setUint16(14, 33, true);
      central.setUint32(16, crc, true);
      central.setUint32(20, bytes.length, true);
      central.setUint32(24, bytes.length, true);
      central.setUint16(28, name.length, true);
      central.setUint32(42, offset, true);
      sections.push(local.buffer, name, bytes);
      directory.push(central.buffer, name);
      offset += 30 + name.length + bytes.length;
      directorySize += 46 + name.length;
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, directorySize, true);
    end.setUint32(16, offset, true);
    return new Blob([...sections, ...directory, end.buffer],
      { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }

  function worksheet(rows) {
    const widths = rows[0].length === 2 ? [22, 42, 14, 16] : [23, 18, 24, 16, 16, 14, 22, 14, 22];
    const columns = widths.map((width, index) =>
      `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join("");
    return `<worksheet xmlns="${spreadsheet}"><cols>${columns}</cols><sheetData>${rows.map((row, index) =>
      `<row r="${index + 1}">${row.map((value, column) => {
        const ref = String.fromCharCode(65 + column) + (index + 1);
        return typeof value === "number"
          ? `<c r="${ref}"><v>${value}</v></c>`
          : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
      }).join("")}</row>`).join("")}</sheetData></worksheet>`;
  }

  function download(name, summary, failure) {
    const contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
    const files = [
      ["[Content_Types].xml", `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${contentType}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${contentType}worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="${contentType}worksheet+xml"/></Types>`],
      ["_rels/.rels", `<Relationships xmlns="${packageRels}"><Relationship Id="rId1" Type="${officeRels}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ["xl/workbook.xml", `<workbook xmlns="${spreadsheet}" xmlns:r="${officeRels}"><sheets><sheet name="汇总" sheetId="1" r:id="rId1"/><sheet name="失败明细" sheetId="2" r:id="rId2"/></sheets></workbook>`],
      ["xl/_rels/workbook.xml.rels", `<Relationships xmlns="${packageRels}"><Relationship Id="rId1" Type="${officeRels}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${officeRels}/worksheet" Target="worksheets/sheet2.xml"/></Relationships>`],
      ["xl/worksheets/sheet1.xml", worksheet(summary)],
      ["xl/worksheets/sheet2.xml", worksheet(failure)],
    ];
    const url = URL.createObjectURL(zip(files));
    const link = document.createElement("a");
    link.href = url;
    link.download = name + ".xlsx";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  root.ReportXlsx = { download };
})(window);
