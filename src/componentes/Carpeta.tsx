// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * «Mi carpeta»: los trámites que la persona juntó (hasta seis) para llevárselos en un solo PDF con
 * portada (índice, lo que se pide en más de un trámite, costos y oficinas) o abrirlos en su celular
 * con un código. Se guarda solo en este equipo; en el quiosco se vacía con cada persona.
 */
import { useEffect, useRef, useState } from "react";
import type { Tramite } from "../modelos/tipos";
import { useDatos } from "../servicios/datos";
import { useCarpeta, useLetraGrande, type Recordado } from "../servicios/local";
import { codigoDeCarpeta, crearPdfDeFichas, enlaceDeCarpeta, motor } from "../servicios/motor";
import { entregarArchivo } from "../utiles/formato";
import { Icono } from "./Iconos";
import { BotonLetraGrande, Dialogo, QR } from "./Piezas";

interface Listo { clave: string; archivo: Blob; nombre: string }

export function Carpeta({ abierta, alCerrar, alAbrir }: { abierta: boolean; alCerrar(): void; alAbrir(t: Recordado): void }) {
  const carpeta = useCarpeta();
  const { salud } = useDatos();
  const [grande, setGrande] = useLetraGrande();
  const [listo, setListo] = useState<Listo | null>(null);
  const [estado, setEstado] = useState<"" | "preparando" | "error" | "hecho">("");
  const numeros = carpeta.lista.map((x) => x.numero);
  const clave = numeros.join("-") + (grande ? "|g" : "|n");
  const espera = useRef<{ clave: string; promesa: Promise<Listo | null> } | null>(null);
  const institucion = salud?.institucion ?? "";

  const preparar = (): Promise<Listo | null> => {
    if (espera.current?.clave === clave) return espera.current.promesa;
    setEstado("preparando");
    const para = clave;
    const ids = carpeta.lista.map((x) => x.id);
    const promesa = (async () => {
      const tramites = (await Promise.all(ids.map((id) => motor.tramite(id)))).filter((t): t is Tramite => Boolean(t));
      if (!tramites.length) throw new Error("vacía");
      const pdf = await crearPdfDeFichas(tramites.map((tramite) => ({ tramite })), { institucion, titulo: "Ficha de trámite", grande: para.endsWith("|g"), portada: true });
      return { clave: para, archivo: pdf.archivo, nombre: pdf.nombre };
    })().then((r) => { if (espera.current?.clave === para) { setListo(r); setEstado(""); } return r; })
      .catch(() => { if (espera.current?.clave === para) { espera.current = null; setEstado("error"); } return null; });
    espera.current = { clave: para, promesa };
    return promesa;
  };
  // El PDF se prepara al abrir la carpeta: así, al tocar el botón, el celular abre enseguida su menú de compartir.
  // (Un momento después, para que primero se vea la lista; en equipos modestos se prepara hasta que se pide.)
  useEffect(() => {
    if (!abierta || !carpeta.lista.length || document.documentElement.classList.contains("equipo-modesto")) return;
    const espera = window.setTimeout(() => { void preparar(); }, 600);
    return () => window.clearTimeout(espera);
  }, [abierta, clave]); // eslint-disable-line react-hooks/exhaustive-deps

  const alDia = listo && listo.clave === clave ? listo : null;
  const bajar = async () => {
    const pdf = alDia ?? (await preparar());
    if (!pdf) return;
    const como = await entregarArchivo(pdf.archivo, pdf.nombre, "Mi carpeta de trámites");
    if (como !== "cancelado") setEstado("hecho");
  };
  const total = carpeta.lista.length;
  return (
    <Dialogo abierto={abierta} alCerrar={alCerrar} titulo="Mi carpeta" clase="dialogo-carpeta">
      {!total ? (
        <div className="carpeta-vacia">
          <p><strong>Su carpeta está vacía.</strong></p>
          <p>En cada trámite toque «Agregar a mi carpeta». Puede juntar hasta seis y llevárselos en un solo PDF, con índice y la lista de oficinas.</p>
        </div>
      ) : (
        <div className="carpeta">
          <ul className="carpeta-lista">
            {carpeta.lista.map((x) => (
              <li key={x.id}>
                <span className="carpeta-numero" title="Número de trámite">{x.numero}</span>
                <button type="button" className="carpeta-nombre" onClick={() => alAbrir(x)} title="Abrir este trámite"><strong>{x.nombre}</strong><small>{x.area}</small></button>
                <button type="button" className="carpeta-quitar" onClick={() => carpeta.alternar(x)} aria-label={"Quitar «" + x.nombre + "» de la carpeta"} title="Quitar de la carpeta"><Icono nombre="cerrar" tam={18} /></button>
              </li>
            ))}
          </ul>
          <div className="carpeta-acciones">
            <button type="button" className="boton" onClick={() => void bajar()} aria-busy={estado === "preparando"}>
              <Icono nombre="pdf" tam={18} />{estado === "error" ? "Reintentar el PDF" : estado === "preparando" && !alDia ? "Preparando el PDF…" : total === 1 ? "Descargar en PDF" : `Descargar los ${total} en un PDF`}
            </button>
            <BotonLetraGrande grande={grande} alCambiar={setGrande} />
            {estado === "hecho" ? <span className="carpeta-hecho" role="status">PDF listo</span> : null}
          </div>
          <p className="carpeta-nota">El PDF trae una portada con el índice, lo que le piden en más de un trámite, el costo de cada uno y las oficinas que va a visitar.</p>
          <div className="carpeta-codigo">
            <QR texto={enlaceDeCarpeta(numeros)} lado={132} />
            <div>
              <p>Escanee el código para abrir su carpeta en el celular. En la ventanilla puede decir:</p>
              <p className="carpeta-clave"><strong>{codigoDeCarpeta(numeros)}</strong></p>
            </div>
          </div>
          <p className="dialogo-acciones"><button type="button" className="enlace-boton" onClick={carpeta.vaciar}>Vaciar la carpeta</button></p>
        </div>
      )}
    </Dialogo>
  );
}
