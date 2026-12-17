'use client';
import { AppsnapshotsSchema } from '../AppsnapshotsSchema';
import SmartGrid from '../../moduleControl/UiControl/SmartGrid';
import AppsnapshotsActions from '../logicControl/actionsRegistry';
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import GridViewSwitcher from '../../moduleControl/UiControl/GridViewSwitcher';
import ExcelSheetGrid from '../../moduleControl/UiControl/SmartGridSheet';

// Thin wrapper only — all real grid logic lives in components/EntityGrid.jsx
// export default function AppsnapshotsList() {
//   return <SmartGrid moduleActions={AppsnapshotsActions} schema={AppsnapshotsSchema} title="Appsnapshots" />;
// }PaidInvoicesSchema.label
export default function AppsnapshotsList({
  fixedQuery = {},
  dataOut = {},
  title = AppsnapshotsSchema.label,
  description = `${AppsnapshotsSchema.label} list`,
  customProfilePath = './profile',
  moduleActions = AppsnapshotsActions,
  schema = AppsnapshotsSchema,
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