'use client';
import { ServerchecksSchema } from '../ServerchecksSchema';
import SmartGrid from '../../moduleControl/UiControl/SmartGrid';
import ServerchecksActions from '../logicControl/actionsRegistry';
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import GridViewSwitcher from '../../moduleControl/UiControl/GridViewSwitcher';
import ExcelSheetGrid from '../../moduleControl/UiControl/SmartGridSheet';

// Thin wrapper only — all real grid logic lives in components/EntityGrid.jsx
// export default function ServerchecksList() {
//   return <SmartGrid moduleActions={ServerchecksActions} schema={ServerchecksSchema} title="Serverchecks" />;
// }PaidInvoicesSchema.label
export default function ServerchecksList({
  fixedQuery = {},
  dataOut = {},
  title = ServerchecksSchema.label,
  description = `${ServerchecksSchema.label} list`,
  customProfilePath = './profile',
  moduleActions = ServerchecksActions,
  schema = ServerchecksSchema,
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