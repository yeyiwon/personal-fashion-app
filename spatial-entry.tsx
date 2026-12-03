import {createRoot} from 'react-dom/client';
import {StudioProvider} from './studio';
import SpatialPreview from './design/spatial/SpatialPreview';
import 'pretendard/dist/web/variable/pretendardvariable.css';
import './ui/registration.css';
import './design/spatial/scene.css';
import './design/spatial/controls.css';

createRoot(document.getElementById('spatial')!).render(<StudioProvider><SpatialPreview/></StudioProvider>);
