import SdShell from '../../SdShell';
import DatabaseForm from '../../DatabaseForm';

export default function NewDatabasePage() {
  return (
    <SdShell crumb="Databases" title="Add database" statusText="A MySQL or PostgreSQL database on one of your servers." statusTone="white" hasSampleData={false}>
      <DatabaseForm />
    </SdShell>
  );
}
