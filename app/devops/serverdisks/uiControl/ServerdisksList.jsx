'use client';
import { ServerdisksSchema } from '../ServerdisksSchema';
import SmartGrid from '../../moduleControl/UiControl/SmartGrid';
import ServerdisksActions from '../logicControl/actionsRegistry';
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import GridViewSwitcher from '../../moduleControl/UiControl/GridViewSwitcher';
import ExcelSheetGrid from '../../moduleControl/UiControl/SmartGridSheet';

// Thin wrapper only — all real grid logic lives in components/EntityGrid.jsx
// export default function ServerdisksList() {
//   return <SmartGrid moduleActions={ServerdisksActions} schema={ServerdisksSchema} title="Serverdisks" />;
// }PaidInvoicesSchema.label
export default function ServerdisksList({
  fixedQuery = {},
  dataOut = {},
  title = ServerdisksSchema.label,
  description = `${ServerdisksSchema.label} list`,
  customProfilePath = './profile',
  moduleActions = ServerdisksActions,
  schema = ServerdisksSchema,
  hiddenActions=[],

}) {
  return (
    <GridViewSwitcher
      table={SmartGridClean}
      sheet={ExcelSheetGrid}
      start="table"
      moduleActions={moduleActions}
      schema={schema}
      title={title}
      description={description}
      customProfilePath={customProfilePath}
      fixedQuery={fixedQuery}
      dataOut={dataOut}
      hiddenActions={hiddenActions}
    />
  );
}