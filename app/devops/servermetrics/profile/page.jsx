import { Suspense } from 'react';
import { hiveRoutes } from '../../../appConfigs/hiveRoutes';
import ServermetricsProfile from '../uiControl/ServermetricsProfile';


export async function generateMetadata({ searchParams }) {
  const mosyTitle = "Servermetrics profile"//searchParams?.mosyTitle || "Tasks";

  return {
    title: mosyTitle ? decodeURIComponent(mosyTitle) : `Servermetrics Profile`,
    description: 'Servermetrics profile / item details',
    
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
                 <ServermetricsProfile />
               </Suspense>
            </div>
          </div>
        </div>
    </>
)
}

