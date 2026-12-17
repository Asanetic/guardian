import { Suspense } from 'react';
import { hiveRoutes } from '../../../appConfigs/hiveRoutes';
import AppsnapshotsProfile from '../uiControl/AppsnapshotsProfile';


export async function generateMetadata({ searchParams }) {
  const mosyTitle = "Appsnapshots profile"//searchParams?.mosyTitle || "Tasks";

  return {
    title: mosyTitle ? decodeURIComponent(mosyTitle) : `Appsnapshots Profile`,
    description: 'Appsnapshots profile / item details',
    
    icons: {
      icon: `${hiveRoutes.hiveBaseRoute}/logo.png`
    },    
  };
}
export default function Page() {

return (
     <>
        <div className="main-wrapper">
          <div className="page-wrapper">
            <div className="content container-fluid p-0 m-0 ">
               <Suspense fallback={<div className="col-md-12 p-5 text-center h3">Loading...</div>}>
                 <AppsnapshotsProfile />
               </Suspense>
            </div>
          </div>
        </div>
    </>
)
}

