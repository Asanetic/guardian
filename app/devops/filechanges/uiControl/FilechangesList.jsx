'use client';
import { FilechangesSchema } from '../FilechangesSchema';
import SmartGrid from '../../moduleControl/UiControl/SmartGrid';
import FilechangesActions from '../logicControl/actionsRegistry';
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import GridViewSwitcher from '../../moduleControl/UiControl/GridViewSwitcher';
import ExcelSheetGrid from '../../moduleControl/UiControl/SmartGridSheet';

// Thin wrapper only — all real grid logic lives in components/EntityGrid.jsx
// export default function FilechangesList() {
//   return <SmartGrid moduleActions={FilechangesActions} schema={FilechangesSchema} title="Filechanges" />;
// }PaidInvoicesSchema.label
export default function FilechangesList({
  fixedQuery = {},
  dataOut = {},
  title = FilechangesSchema.label,
  description = `${FilechangesSchema.label} list`,
  customProfilePath = './profile',
  moduleActions = FilechangesActions,
  schema = FilechangesSchema,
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