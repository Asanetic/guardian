import { Suspense } from 'react';
import { hiveRoutes } from '../../../appConfigs/hiveRoutes';
import ServerchecksProfile from '../uiControl/ServerchecksProfile';


export async function generateMetadata({ searchParams }) {
  const mosyTitle = "Serverchecks profile"//searchParams?.mosyTitle || "Tasks";

  return {
    title: mosyTitle ? decodeURIComponent(mosyTitle) : `Serverchecks Profile`,
    description: 'Serverchecks profile / item details',
    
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
                 <ServerchecksProfile />
               </Suspense>
            </div>
          </div>
        </div>
    </>
)
}

