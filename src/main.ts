/**
 * WayFold: entry point.
 *
 * Sets up Zod for the Content-Security-Policy, loads the font and styles, and starts the app.
 */

import "./core/zod-config";
import "@fontsource-variable/manrope/wght.css";
import "./styles/index.css";
import { startApp } from "./app/controller";

startApp();
