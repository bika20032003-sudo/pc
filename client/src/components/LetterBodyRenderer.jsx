import React from 'react';
import { parseBodySegments } from '../utils/letterTables';

/**
 * Renders an official letter body (paragraphs + bordered inline MOI tables)
 * safely via React JSX without raw HTML injection.
 */
export default function LetterBodyRenderer({
  bodyText = '',
  fallbackText = '',
  className = 'body-main-clause',
  style = {}
}) {
  const effectiveSource = bodyText && String(bodyText).trim() ? bodyText : fallbackText;
  const segments = parseBodySegments(effectiveSource);

  return (
    <div className={className} style={style}>
      {segments.map((seg, idx) => {
        if (seg.type === 'text') {
          const textVal = String(seg.text || '').replace(/^\n+|\n+$/g, '');
          if (!textVal) return null;
          return (
            <div key={`txt_${idx}`} style={{ whiteSpace: 'pre-line', marginBottom: '8px' }}>
              {textVal}
            </div>
          );
        }

        const tbl = seg.table;
        if (!tbl) return null;

        return (
          <div key={tbl.id || `tbl_${idx}`} className="moi-letter-table-block" style={{ margin: '10px 0 14px 0', whiteSpace: 'normal' }}>
            {tbl.caption && (
              <div
                className="moi-letter-table-caption"
                style={{
                  textAlign: 'center',
                  fontWeight: 800,
                  fontSize: '15px',
                  color: '#000000',
                  marginBottom: '6px',
                  whiteSpace: 'normal'
                }}
              >
                {tbl.caption}
              </div>
            )}

            <table
              className="moi-letter-table"
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                direction: 'rtl',
                fontSize: tbl.fontSize || '13px',
                lineHeight: 1.5,
                whiteSpace: 'normal',
                background: '#ffffff'
              }}
            >
              <tbody>
                {tbl.rows.map((row, rIdx) => (
                  <tr key={`r_${rIdx}`}>
                    {row.map((cell, cIdx) => {
                      if (cell.hiddenBy) return null;
                      const CellTag = cell.isHeader ? 'th' : 'td';
                      return (
                        <CellTag
                          key={`c_${rIdx}_${cIdx}`}
                          colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                          rowSpan={cell.rowSpan > 1 ? cell.rowSpan : undefined}
                          style={{
                            border: '1.25px solid #1e293b',
                            padding: '5px 8px',
                            textAlign: cell.align || tbl.align || 'center',
                            verticalAlign: 'middle',
                            backgroundColor: cell.isHeader ? (tbl.headerShade || '#d9d9d9') : '#ffffff',
                            color: '#000000',
                            fontWeight: cell.isHeader ? 800 : 600,
                            whiteSpace: 'normal',
                            minHeight: '24px',
                            WebkitPrintColorAdjust: 'exact',
                            printColorAdjust: 'exact'
                          }}
                        >
                          {cell.text || '\u00A0'}
                        </CellTag>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
