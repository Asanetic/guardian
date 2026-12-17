import SdShell from '../../SdShell';
import ServerForm from '../../ServerForm';

export default function NewServerPage() {
  return (
    <SdShell crumb="Servers" title="Add server" statusText="Status is set automatically once the server checks in." statusTone="white" hasSampleData={false}>
      <ServerForm />
    </SdShell>
  );
}
