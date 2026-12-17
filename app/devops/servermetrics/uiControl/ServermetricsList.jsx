'use client';
import { ServermetricsSchema } from '../ServermetricsSchema';
import SmartGrid from '../../moduleControl/UiControl/SmartGrid';
import ServermetricsActions from '../logicControl/actionsRegistry';
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import GridViewSwitcher from '../../moduleControl/UiControl/GridViewSwitcher';
import ExcelSheetGrid from '../../moduleControl/UiControl/SmartGridSheet';

// Thin wrapper only — all real grid logic lives in components/EntityGrid.jsx
// export default function ServermetricsList() {
//   return <SmartGrid moduleActions={ServermetricsActions} schema={ServermetricsSchema} title="Servermetrics" />;
// }PaidInvoicesSchema.label
export default function ServermetricsList({
  fixedQuery = {},
  dataOut = {},
  title = ServermetricsSchema.label,
  description = `${ServermetricsSchema.label} list`,
  customProfilePath = './profile',
  moduleActions = ServermetricsActions,
  schema = ServermetricsSchema,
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