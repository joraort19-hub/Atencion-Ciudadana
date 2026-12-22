/** Arranque: rutas, datos, glosario, tema, letra y fondo decorativo.
 *  CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA. */
import "./estilos/avenir-licenciada.css";
import "./estilos/base.css";
import "./estilos/paisaje.css";
import "./estilos/marca.css";
import "./estilos/temas.css";
import "./estilos/light.css";
import { Component, StrictMode, lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { ProveedorDeGlosario } from "./componentes/Glosario";
import { aplicarTemaGuardado } from "./componentes/Tema";
import { ponerPaisaje } from "./recursos/paisaje.js";
import { ProveedorDeDatos } from "./servicios/datos";
import { adminAbierto, aplicarLetraGuardada, borrarTodo, cerrarAdmin, vigilarCasa, vigilarInstalacion } from "./servicios/local";
import { Ciudadano } from "./vistas/Ciudadano";

// Lo que casi no se abre se descarga solo cuando se necesita (propuesta 15).
const Privacidad = lazy(() => import("./vistas/Privacidad").then((m) => ({ default: m.Privacidad })));
const Estado = lazy(() => import("./vistas/Estado").then((m) => ({ default: m.Estado })));
const Cambios = lazy(() => import("./vistas/Cambios").then((m) => ({ default: m.Cambios })));
// La ventanilla es para el personal: la ciudadanía no descarga ese código.
const Chat = lazy(() => import("./chat/Chat").then((m) => ({ default: m.Chat })));
const Ventanilla = lazy(() => import("./vistas/Ventanilla").then((m) => ({ default: m.Ventanilla })));
// Panel de administración: solo se descarga cuando alguien hace la seña de la casa de la quebrada.
// Si no hay internet para descargarlo, se explica en lugar de dejar la pantalla en blanco.
const Panel = lazy(() => import("./admin/Panel").catch(() => ({
  default: () => <p className="adm-sin-red">El panel de administración necesita internet. Revise la conexión y vuelva a intentarlo.</p>,
})));

/** El panel solo se muestra si se acaba de hacer la seña; si no, de vuelta al inicio. La seña sirve
    para una sola entrada: al salir del panel (o cambiar de pantalla) hay que repetirla. */
function RutaAdmin() {
  const [permitido] = useState(adminAbierto);
  useEffect(() => { if (permitido) cerrarAdmin(); }, [permitido]);
  if (!permitido) return <Navigate to="/" replace />;
  return <Suspense fallback={null}><Panel /></Suspense>;
}

aplicarTemaGuardado();
aplicarLetraGuardada();
// El navegador avisa muy pronto que la página se puede instalar: se escucha desde el arranque.
vigilarInstalacion();
// En equipos modestos, menos animación (propuesta 16).
const nav = navigator as Navigator & { deviceMemory?: number };
if ((nav.hardwareConcurrency && nav.hardwareConcurrency <= 2) || (nav.deviceMemory && nav.deviceMemory <= 2)) document.documentElement.classList.add("equipo-modesto");
// El fondo se pinta cuando la página ya respondió: no compite con la primera carga.
const despues = (window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
if (despues) despues(() => ponerPaisaje(), { timeout: 1200 }); else setTimeout(ponerPaisaje, 300);
// Cinco toques en la casa de la cima de la quebrada abren el inicio de sesión de administración.
vigilarCasa(() => { window.location.hash = "#/admin"; });

/**
 * Resguardo: si algo inesperado falla al dibujar una pantalla, en lugar de dejarla en blanco se ofrece
 * volver a empezar (se borra lo que la página guardó en este equipo y se recarga).
 */
class Resguardo extends Component<{ children: ReactNode }, { falla: boolean }> {
  state = { falla: false };
  static getDerivedStateFromError() { return { falla: true }; }
  componentDidCatch(error: unknown) { console.warn("Atención Ciudadana: se recuperó de un error", error); }
  render() {
    if (!this.state.falla) return this.props.children;
    return (
      <div className="resguardo" role="alert">
        <span className="resguardo-escudo" aria-hidden="true" />
        <h1>Algo no salió bien</h1>
        <p>Toque el botón para volver a empezar. Sus datos no se envían a ningún lado.</p>
        <button type="button" className="boton" onClick={() => { borrarTodo(); window.location.hash = "#/"; window.location.reload(); }}>Volver a empezar</button>
      </div>
    );
  }
}

// Dentro del marco de otra página no se arranca nada (ver index.html).
if (!document.documentElement.hasAttribute("data-enmarcada")) createRoot(document.getElementById("raiz")!).render(
  <StrictMode>
    <Resguardo>
    <HashRouter>
      <ProveedorDeDatos>
        <ProveedorDeGlosario>
          <Routes>
            <Route path="/" element={<Ciudadano />} />
            <Route path="/ciudadano" element={<Ciudadano />} />
            <Route path="/ventanilla" element={<Suspense fallback={null}><Ventanilla /></Suspense>} />
            <Route path="/privacidad" element={<Suspense fallback={null}><Privacidad /></Suspense>} />
            <Route path="/estado" element={<Suspense fallback={null}><Estado /></Suspense>} />
            <Route path="/cambios" element={<Suspense fallback={null}><Cambios /></Suspense>} />
            <Route path="/chat" element={<Suspense fallback={null}><Chat /></Suspense>} />
            <Route path="/admin" element={<RutaAdmin />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ProveedorDeGlosario>
      </ProveedorDeDatos>
    </HashRouter>
    </Resguardo>
  </StrictMode>,
);
