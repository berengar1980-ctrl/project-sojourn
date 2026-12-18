import './ui/styles.css';
import './ui/start/start-menu.css';
import './ui/start/character-editor.css';
import './ui/start/insignia-picker.css';
import './ui/start/campaign-loading.css';
import './ui/styles/cargo-scanner.css';
import './ui/styles/star-map-menu.css';
import { bootstrap } from './app/bootstrap';

const root = document.querySelector<HTMLElement>('#app');

bootstrap(root);
