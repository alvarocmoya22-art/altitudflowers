const APPS_SCRIPT_ESTADO_CUENTA_URL = '';
const DRIVE_FOLDER_FACTURAS_ID = '';
const APPS_SCRIPT_COMPARATIVO_PROYECCION_URL = '';
window.ALTITUD={sheetId:'1QogpATp_-37gz23PAapTVsNHYNzo3XnnbFxflb0xKYo',appsScriptUrl:'https://script.google.com/macros/s/AKfycby7VHkZunuMMNjHe9dSzZ6ey1x8dRtf8C6GOC_UCCrAYIJRnn1l4IuxMGuS8ubnS-c7lA/exec',estadoCuentaUrl:APPS_SCRIPT_ESTADO_CUENTA_URL,comparativoProyeccionUrl:APPS_SCRIPT_COMPARATIVO_PROYECCION_URL,driveFolderFacturasId:DRIVE_FOLDER_FACTURAS_ID,variedades:['NEW RED','SPRING PEACH','GREEN XL'],medidasComerciales:['70','60','55','50'],tallosPorBunch:10,tallosPorAtadoNacional:20,qualityCutoverDate:'2026-08-20',camasPorSiembra:7,totalSiembras:14,coldRoomStartDate:'2026-10-12',fieldFlowStartDate:'2026-10-12',diasCreditoCliente:45,sheets:{usuarios:'USUARIOS',produccion:'PRODUCCION_CAMPO',poscosecha:'POSCOSECHA',controlCalidad:'CONTROL_CALIDAD',rendimientoProcesadoras:'RENDIMIENTO_PROCESADORAS',cuartoFrio:'CUARTO_FRIO',ventas:'VENTAS_VENDEDORES',estadoCuenta:'ESTADO_CUENTA',ingresos:'INGRESOS',facturas:'FACTURAS',pagosClientes:'PAGOS_CLIENTES',proyeccion:'PROYECCION',proyeccionCosecha:'PROYECCION_COSECHA',comparativoProyeccion:'COMPARATIVO_PROYECCION',clientes:'CLIENTES',vendedores:'VENDEDORES',variedades:'VARIEDADES',precios:'PRECIOS',reportes:'REPORTES',configuracion:'CONFIGURACION',datosWeb:'DATOS_WEB',tiposCaja:'TIPOS_CAJA',cajas:'CAJAS',cajasDetalle:'CAJAS_DETALLE',guias:'GUIAS_REMISION',articulos:'ARTICULOS',movimientosInventario:'MOVIMIENTOS_INVENTARIO',aplicaciones:'APLICACIONES',aplicacionesDetalle:'APLICACIONES_DETALLE'}};
const $=id=>document.getElementById(id);
const fmtInt=n=>new Intl.NumberFormat('es-EC',{maximumFractionDigits:0}).format(Number(n)||0);
const fmtPct=n=>`${((Number(n)||0)*100).toFixed(1).replace('.',',')}%`;
const fmtMoney=n=>new Intl.NumberFormat('es-EC',{style:'currency',currency:'USD'}).format(Number(n)||0);
const text=value=>String(value??'').trim();
function normalizeVariety(value){const v=text(value||'SIN VARIEDAD').toUpperCase();if(v==='RED'||v==='NEW RED')return'NEW RED';if(v==='PEACH'||v==='SPRING'||v==='SPRING PEACH')return'SPRING PEACH';if(v==='GREEN'||v==='GREEN XL')return'GREEN XL';return v}
function asNumber(value){if(typeof value==='number')return value;let cleaned=String(value??'').trim().replace(/[^\d,.-]/g,'');if(!cleaned)return 0;if(cleaned.includes(','))cleaned=cleaned.replace(/\./g,'').replace(',','.');else if(cleaned.includes('.')){const parts=cleaned.split('.');const last=parts[parts.length-1];const entero=parts[0].replace('-','');// "13.050" son trece mil cincuenta, pero "0.025" no puede ser un separador de
// miles: nadie escribe cero mil. Sin esta guarda, un precio de 0,025 por tallo
// se leia como 25 y una venta nacional quedaba mil veces mas cara.
cleaned=(last.length===3&&parts.length>1&&entero&&entero!=='0')?parts.join(''):cleaned}return Number(cleaned)||0}
function todayISO(){return new Date().toISOString().slice(0,10)}
function gvizToObjects(json){const headers=json.table.cols.map((col,index)=>text(col.label||col.id||`col_${index}`));return json.table.rows.map(row=>{const obj={};headers.forEach((header,index)=>{const cell=row.c[index];obj[header]=cell?(cell.f??cell.v??''):''});return obj})}
/* headers=1 no es un adorno: sin el, Google adivina cuantas filas son encabezado
   y se equivoca en las hojas donde TODAS las columnas son texto. En CONFIGURACION
   decidia que el encabezado eran dos filas, bautizaba la columna como
   "clave empresa_razon_social" y se comia el primer dato. El resultado era que
   los datos fijos de la guia se guardaban bien pero la pantalla salia vacia. */
async function loadSheet(sheetName){const url=`https://docs.google.com/spreadsheets/d/${ALTITUD.sheetId}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(sheetName)}&cacheBust=${Date.now()}`;const res=await fetch(url);if(!res.ok)throw new Error(`No se pudo leer ${sheetName}`);const body=await res.text();const json=JSON.parse(body.substring(body.indexOf('{'),body.lastIndexOf('}')+1));return gvizToObjects(json)}
function localDataRows(key){return window.ALTITUD_LOCAL_DATA&&Array.isArray(window.ALTITUD_LOCAL_DATA[key])?window.ALTITUD_LOCAL_DATA[key]:[]}
function normalizeProcessed(rows){return(rows||[]).map(row=>{const status=text(row.estado).toUpperCase(),shiftedStatus=text(row.minutos_trabajados).toUpperCase();const estado=['REGISTRADO','ELIMINADO','ANULADO','VENDIDO'].includes(status)?status:(['REGISTRADO','ELIMINADO','ANULADO'].includes(shiftedStatus)?shiftedStatus:'REGISTRADO');const fecha=normalizarFecha(row.fecha);const t70=asNumber(row.tallos_70),t60=asNumber(row.tallos_60),t55=asNumber(row.tallos_55),t50=asNumber(row.tallos_50),nacional=asNumber(row.nacional),basura=asNumber(row.basura),comercial=t70+t60+t55+t50,computed=comercial+nacional+basura,procesados=asNumber(row.tallos_procesados)||computed;return{id_poscosecha:text(row.id_poscosecha||row.id_registro),fecha,semana:asNumber(row.semana)||isoWeekAltitud(fecha),siembra:text(row.siembra||row.bloque),cama:text(row.cama),variedad:normalizeVariety(row.variedad),tallos_procesados:procesados,tallos_70:t70,tallos_60:t60,tallos_55:t55,tallos_50:t50,nacional,basura,comercial,util:comercial+nacional,responsable:text(row.responsable).toUpperCase(),categoria:normalizarCategoria(row.categoria),minutos_trabajados:asNumber(row.minutos_trabajados)||asNumber(row.observaciones),observaciones:asNumber(row.observaciones)&&shiftedStatus?'':text(row.observaciones||row.observacion),creado_en:text(row.creado_en||row.origen),origen:text(row.origen),estado}}).filter(row=>row.variedad&&row.estado!=='ELIMINADO'&&row.estado!=='ANULADO'&&(row.tallos_procesados||row.util))}
function normalizeQuality(rows){return(rows||[]).map(row=>{const fechaProceso=normalizarFecha(row.fecha_proceso||row.fecha),fechaControl=normalizarFecha(row.fecha_control||row.fecha_registro||row.creado_en),variedad=normalizeVariety(row.variedad),ids=text(row.ids_poscosecha||row.id_poscosecha),categoria=normalizarCategoria(row.categoria);const a70=asNumber(row.tallos_70_aprobados),a60=asNumber(row.tallos_60_aprobados),a55=asNumber(row.tallos_55_aprobados),a50=asNumber(row.tallos_50_aprobados),nacional=asNumber(row.nacional_aprobado),aprobados=asNumber(row.tallos_aprobados)||(a70+a60+a55+a50+nacional),declarados=asNumber(row.tallos_declarados)||aprobados,rechazados=Math.max(0,asNumber(row.tallos_rechazados)||(declarados-aprobados));let estado=text(row.estado_calidad||row.estado).toUpperCase();if(!['APROBADO','AJUSTADO','RECHAZADO'].includes(estado))estado=aprobados<=0?'RECHAZADO':aprobados<declarados?'AJUSTADO':'APROBADO';return{id_control_calidad:text(row.id_control_calidad),id_poscosecha:text(row.id_poscosecha)||ids,ids_poscosecha:ids,categoria,clave_control:text(row.clave_control)||qualityGroupKey(fechaProceso,variedad,categoria),fecha_proceso:fechaProceso,fecha_control:fechaControl,fecha:fechaControl,semana:asNumber(row.semana)||isoWeekAltitud(fechaProceso),variedad,procesadora:text(row.procesadora||row.responsable||'TOTAL DIA').toUpperCase(),procesadoras:text(row.procesadoras),registros_procesados:asNumber(row.registros_procesados)||qualityPosIds({ids_poscosecha:ids}).length,tallos_declarados:declarados,tallos_70_aprobados:a70,tallos_60_aprobados:a60,tallos_55_aprobados:a55,tallos_50_aprobados:a50,nacional_aprobado:nacional,tallos_aprobados:aprobados,tallos_rechazados:rechazados,estado_calidad:estado,controlador:text(row.controlador).toUpperCase(),motivo_rechazo:text(row.motivo_rechazo),observaciones:text(row.observaciones||row.observacion),creado_en:text(row.creado_en||row.fecha_registro),actualizado_en:text(row.actualizado_en),origen:text(row.origen)}}).filter(row=>row.ids_poscosecha&&row.variedad&&['APROBADO','AJUSTADO','RECHAZADO'].includes(row.estado_calidad))}
// Camas: en la hoja se guardan como 'C1, C2, C4'. El prefijo evita que Sheets
// interprete '1, 2' como un numero decimal o '5 6 7' como una fecha, que es lo
// que paso con el registro historico que quedo escrito como '5 6 2007'.
function normalizarCamas(valor){const maximo=(window.ALTITUD&&ALTITUD.camasPorSiembra)||7;const nums=(text(valor).match(/\d+/g)||[]).map(Number).filter(n=>n>=1&&n<=maximo);return Array.from(new Set(nums)).sort((a,b)=>a-b)}
function formatearCamas(lista){return (lista||[]).map(n=>`C${n}`).join(', ')}
function formatearSiembras(lista){return (lista||[]).map(n=>`S${n}`).join(', ')}
function normalizarSiembras(valor){const maximo=(window.ALTITUD&&ALTITUD.totalSiembras)||14;const nums=(text(valor).match(/\d+/g)||[]).map(Number).filter(n=>n>=1&&n<=maximo);return Array.from(new Set(nums)).sort((a,b)=>a-b)}
// Concilia lo cortado en campo contra lo procesado en poscosecha, por variedad y
// por orden de fecha (el corte mas viejo se procesa primero). No cuadra por fecha
// exacta porque se corta un dia y se procesa al siguiente.
function saldoCampoPorCorte(produccionRows,poscosechaRows){const desde=(window.ALTITUD&&ALTITUD.fieldFlowStartDate)||'';const cortes=(produccionRows||[]).map(row=>({fecha:normalizarFecha(row.fecha),variedad:normalizeVariety(row.variedad),siembra:text(row.siembra||row.bloque),camas:formatearCamas(normalizarCamas(row.cama)),cortado:asNumber(row.tallos_cortados),estado:text(row.estado).toUpperCase()})).filter(row=>row.fecha>=desde&&row.variedad&&row.cortado>0&&row.estado!=='ELIMINADO'&&row.estado!=='ANULADO').sort((a,b)=>a.fecha.localeCompare(b.fecha));const resto={};(poscosechaRows||[]).forEach(row=>{const fecha=normalizarFecha(row.fecha);if(fecha<desde)return;const variedad=normalizeVariety(row.variedad);if(!variedad)return;resto[variedad]=(resto[variedad]||0)+asNumber(row.tallos_procesados)});const conciliados=cortes.map(corte=>{const disponible=resto[corte.variedad]||0;const procesado=Math.min(disponible,corte.cortado);resto[corte.variedad]=disponible-procesado;return{...corte,procesado,pendiente:corte.cortado-procesado}});const sinCorte=Object.keys(resto).filter(v=>resto[v]>0).map(v=>({variedad:v,tallos:resto[v]}));return{cortes:conciliados,sinCorte}}
function normalizarCategoria(valor){const v=text(valor).toUpperCase().replace(/[^AB]/g,'');return v==='A'||v==='B'?v:''}
// La categoria se agrega al final de la clave. Si viene vacia, la clave queda
// igual que antes (fecha|variedad): asi los controles ya registrados, que son
// anteriores a la categoria, siguen reconociendose y no reaparecen pendientes.
function qualityGroupKey(fecha,variedad,categoria){const base=`${normalizarFecha(fecha)}|${normalizarVariedad(variedad)}`;const cat=normalizarCategoria(categoria);return cat?`${base}|${cat}`:base}
function qualityPosIds(row){return text(row?.ids_poscosecha||row?.id_poscosecha).split('|').map(text).filter(Boolean)}
function esMedidaComercial(medida){return ALTITUD.medidasComerciales.includes(normalizarMedida(medida))}
function saleLooksNational(row){const tipo=text(row.tipo).toUpperCase(),obs=text(row.observaciones).toUpperCase(),medida=normalizarMedida(row.medida_cm||row.medida);if(tipo==='NACIONAL'||medida==='NACIONAL')return true;if(esMedidaComercial(medida))return false;return /\bNAC|\bNACIONAL|DESCARTE/.test(obs)||asNumber(row.precio_unitario)<=0.03}
/* ===== Armado de cajas =====
   Las capacidades van en TALLOS, igual que la lamina de Illusion, no en bunches.
   Una caja puede llevar varias medidas a la vez: cada medida ocupa la fraccion
   tallos/capacidad de esa medida, y la caja esta llena cuando la suma de esas
   fracciones llega a 1. Asi 170 tallos de 60 (media HB) mas 190 de 55 (media HB)
   llenan exactamente una HB. */
const ALTITUD_TIPOS_CAJA_BASE=[
  {tipo:'HB',nombre:'Half Box',largo_cm:103,ancho_cm:25,alto_cm:20,caps:{'70':300,'60':340,'55':380,'50':420}},
  {tipo:'QB',nombre:'Quarter Box',largo_cm:103,ancho_cm:25,alto_cm:15,caps:{'70':150,'60':180,'55':180,'50':200}},
  {tipo:'EB',nombre:'Eighth Box',largo_cm:103,ancho_cm:18,alto_cm:14,caps:{'70':100,'60':120,'55':140,'50':160}}
];
let ALTITUD_TIPOS_CAJA=ALTITUD_TIPOS_CAJA_BASE.map(t=>({...t,caps:{...t.caps}}));
function tiposCaja(){return ALTITUD_TIPOS_CAJA}
function tipoCaja(codigo){const c=text(codigo).toUpperCase();return ALTITUD_TIPOS_CAJA.find(t=>t.tipo===c)||null}
function medidaDeCaja(valor){const m=normalizarMedida(valor);return esMedidaComercial(m)?m:''}
function capacidadCaja(codigo,medida){const t=tipoCaja(codigo),m=medidaDeCaja(medida);return t&&m?asNumber(t.caps[m]):0}
function bunchesPorCaja(codigo,medida){const cap=capacidadCaja(codigo,medida);return cap?Math.floor(cap/(ALTITUD.tallosPorBunch||10)):0}
function dimensionesCaja(codigo){const t=tipoCaja(codigo);return t?`${fmtInt(t.largo_cm)} x ${fmtInt(t.ancho_cm)} x ${fmtInt(t.alto_cm)}`:''}
function etiquetaTipoCaja(codigo){const t=tipoCaja(codigo);return t?`${t.tipo} (${dimensionesCaja(codigo)})`:text(codigo).toUpperCase()}
function tallosDeLinea(linea={}){const directos=asNumber(linea.tallos);if(directos)return Math.max(0,directos);return Math.max(0,asNumber(linea.bunches))*(ALTITUD.tallosPorBunch||10)}
// Ocupacion de una caja con varias medidas adentro. fraccion > 1 = se paso.
function ocupacionCaja(codigo,lineas){
  const porBunch=ALTITUD.tallosPorBunch||10;
  const detalle=(lineas||[]).map(linea=>{
    const medida=medidaDeCaja(linea.medida_cm||linea.medida),tallos=tallosDeLinea(linea),capacidad=capacidadCaja(codigo,medida);
    return{...linea,medida,tallos,bunches:Math.ceil(tallos/porBunch),capacidad,fraccion:capacidad>0?tallos/capacidad:0,sinCapacidad:!capacidad&&tallos>0};
  });
  const fraccion=detalle.reduce((a,l)=>a+l.fraccion,0);
  return{
    tipo:text(codigo).toUpperCase(),
    detalle,
    fraccion,
    libre:Math.max(0,1-fraccion),
    excede:fraccion>1.000001,
    sinCapacidad:detalle.some(l=>l.sinCapacidad),
    tallos:detalle.reduce((a,l)=>a+l.tallos,0),
    bunches:detalle.reduce((a,l)=>a+l.bunches,0)
  };
}
// Cuantos tallos de una medida entran todavia en el espacio libre de la caja.
function cupoRestanteCaja(codigo,lineas,medida){const cap=capacidadCaja(codigo,medida);return cap?Math.max(0,Math.floor(ocupacionCaja(codigo,lineas).libre*cap)):0}
function cajasNecesarias(codigo,medida,tallos){const cap=capacidadCaja(codigo,medida);return cap>0?Math.ceil(Math.max(0,asNumber(tallos))/cap):0}
function resumenLineasCaja(lineas){return(lineas||[]).map(l=>`${normalizarVariedad(l.variedad)} ${medidaLabel(l.medida_cm||l.medida)}${normalizarCategoria(l.categoria)?' '+normalizarCategoria(l.categoria):''}: ${fmtInt(tallosDeLinea(l))} tallos`).join(' | ')}
// El catalogo vive en la hoja TIPOS_CAJA para poder agregar medidas de caja sin
// tocar codigo. Si la hoja no existe todavia, se usa la lista base de arriba.
function setTiposCajaDesdeHoja(rows){
  const limpias=(rows||[]).map(row=>{
    const tipo=text(row.tipo_caja||row.tipo).toUpperCase();
    if(!tipo||text(row.estado).toUpperCase()==='INACTIVO')return null;
    return{tipo,nombre:text(row.nombre)||tipo,largo_cm:asNumber(row.largo_cm),ancho_cm:asNumber(row.ancho_cm),alto_cm:asNumber(row.alto_cm),caps:{'70':asNumber(row.cap_70),'60':asNumber(row.cap_60),'55':asNumber(row.cap_55),'50':asNumber(row.cap_50)}};
  }).filter(Boolean);
  if(limpias.length)ALTITUD_TIPOS_CAJA=limpias;
  return ALTITUD_TIPOS_CAJA;
}
async function cargarTiposCaja(){try{setTiposCajaDesdeHoja(await loadSheet(ALTITUD.sheets.tiposCaja))}catch(err){}return ALTITUD_TIPOS_CAJA}
// Capacidad HB en bunches, derivada del catalogo. Se deja por compatibilidad.
const ALTITUD_HB_CAPACITY={70:30,60:34,55:38,50:42};
// El nacional no se despacha en cajas HB, sale en bunches sueltos. Aqui se
// mira solo el tipo y la medida, no la heuristica de saleLooksNational, que
// marcaria como nacional cualquier fila sin medida ni precio y le borraria
// las cajas sin motivo.
function ventaEnCajas(row={}){const tipo=text(row.tipo).toUpperCase();const medida=normalizarMedida(row.medida_cm||row.medida);return !(tipo==='NACIONAL'||medida==='NACIONAL')}
// El nacional se entrega en atados de 20 tallos; el comercial en bunches de 10.
function tallosPorUnidadVenta(row={}){return ventaEnCajas(row)?(ALTITUD.tallosPorBunch||10):(ALTITUD.tallosPorAtadoNacional||20)}
// Para el nacional los atados se calculan desde los tallos y no se usa el valor
// guardado, porque los registros anteriores a octubre 2026 se guardaron con
// bunches de 10 y mostrarian el doble de atados de los que realmente se entregaron.
function unidadesDeVenta(row={}){const tallos=Math.max(0,asNumber(row.tallos));const porUnidad=tallosPorUnidadVenta(row);if(!ventaEnCajas(row))return Math.ceil(tallos/porUnidad);return Math.max(0,asNumber(row.bunches)||Math.ceil(tallos/porUnidad))}
function shipmentPacking(row={}){const medida=normalizarMedida(row.medida_cm||row.medida),tallos=Math.max(0,asNumber(row.tallos)),bunches=unidadesDeVenta(row),tipoCaja=text(row.tipo_caja||'HB').toUpperCase(),bunchesPorCajaReal=Math.max(1,asNumber(row.bunches_por_caja)||bunchesPorCaja(tipoCaja,medida)||ALTITUD_HB_CAPACITY[medida]||30),cajasEnviadas=Math.max(0,asNumber(row.cajas_enviadas)||Math.ceil(bunches/bunchesPorCajaReal)),cajasCompletas=Math.floor(bunches/bunchesPorCajaReal),bunchesSueltos=Math.max(0,bunches-(cajasCompletas*bunchesPorCajaReal));if(!ventaEnCajas(row))return{tipoCaja:'',bunchesPorCaja:0,cajasEnviadas:0,cajasCompletas:0,bunchesSueltos:bunches,bunches,tallos,enCajas:false};return{tipoCaja,bunchesPorCaja:bunchesPorCajaReal,cajasEnviadas,cajasCompletas,bunchesSueltos,bunches,tallos,enCajas:true}}
function shipmentPackingLabel(row={}){const packing=shipmentPacking(row);if(packing.enCajas===false)return packing.bunches?`Sin caja (${fmtInt(packing.bunches)} atados de ${ALTITUD.tallosPorAtadoNacional||20})`:'Sin caja';if(!packing.cajasEnviadas)return'Sin cajas';const boxLabel=`${fmtInt(packing.cajasEnviadas)} ${packing.cajasEnviadas===1?'caja':'cajas'}`;if(!packing.bunchesSueltos)return boxLabel;const completeLabel=packing.cajasCompletas===1?'completa':'completas';return `${boxLabel} (${fmtInt(packing.cajasCompletas)} ${completeLabel} + ${fmtInt(packing.bunchesSueltos)} b.)`}
function normalizeSales(rows){return(rows||[]).map(row=>{const tipo=text(row.tipo).toUpperCase(),medida=saleLooksNational(row)?'NACIONAL':normalizarMedida(row.medida_cm||row.medida),packing=shipmentPacking({...row,medida_cm:medida}),numeroFactura=text(row.numero_factura),estadoFacturacion=text(row.estado_facturacion||(numeroFactura?'FACTURADO':'PENDIENTE')).toUpperCase();return{id_venta:text(row.id_venta),fecha:normalizarFecha(row.fecha),hora:text(row.hora),vendedor:text(row.vendedor),cliente:text(row.cliente),variedad:normalizeVariety(row.variedad),medida_cm:medida,tipo:tipo||medida,bunches:packing.bunches,tallos:asNumber(row.tallos),precio_unitario:asNumber(row.precio_unitario),total_venta:asNumber(row.total_venta),tipo_caja:packing.tipoCaja,bunches_por_caja:packing.bunchesPorCaja,cajas_enviadas:packing.cajasEnviadas,numero_factura:numeroFactura,estado_facturacion:estadoFacturacion,facturado_en:text(row.facturado_en),estado:text(row.estado||'VENDIDO').toUpperCase(),observaciones:text(row.observaciones),creado_en:text(row.creado_en),origen:text(row.origen),pending:!!row.pending}}).filter(row=>row.variedad&&row.tallos&&row.estado!=='ANULADO'&&row.estado!=='ELIMINADO'&&row.observaciones!=='Prueba local de formulario')}
function loadPendingSales(){try{return normalizeSales(JSON.parse(localStorage.getItem('altitudSalesRows')||'[]'))}catch(err){return[]}}
function savePendingSales(rows){localStorage.setItem('altitudSalesRows',JSON.stringify(rows.filter(row=>row.pending)))}
function buildStock(qualityRows,salesRows){const data=calculateColdRoomStock(qualityRows,salesRows);return data.porVariedad.map(row=>({...row,procesado:row.procesadoUtil,stock:row.stockDisponible}))}
async function loadProcessedAndSales(){let processed=[],quality=[],sales=[];try{processed=normalizeProcessed(await loadSheet(ALTITUD.sheets.poscosecha));if(!processed.length)processed=normalizeProcessed(await loadSheet(ALTITUD.sheets.datosWeb))}catch(err){processed=normalizeProcessed(localDataRows('datos_web'))}try{quality=normalizeQuality(await loadSheet(ALTITUD.sheets.controlCalidad))}catch(err){quality=[]}try{sales=normalizeSales(await loadSheet(ALTITUD.sheets.ventas))}catch(err){sales=[]}const confirmedIds=new Set(sales.map(row=>text(row.id_venta)).filter(Boolean));const pendingSales=loadPendingSales().filter(row=>!confirmedIds.has(text(row.id_venta)));return{processed,quality,sales,pendingSales}}
function normalizeAccounts(rows){return(rows||[]).map(row=>{const valor=asNumber(row.valor||row.valor_factura||row.valor_total),nota=asNumber(row.nota_credito),estadoTexto=text(row.estado).toUpperCase(),saldoCrudo=asNumber(row.saldo||row.saldo_pendiente),saldo=estadoTexto==='PAGADO'?0:saldoCrudo,pagado=Math.max(0,valor-nota-saldo);return{factura:text(row.factura||row.numero_factura),cliente:text(row.cliente),ruc_cedula:text(row.ruc_cedula),fecha:text(row.fecha||row.fecha_emision),valor,saldo,valor_pagado:pagado,nota_credito:nota,estado:estadoTexto,url_pdf_factura:text(row.url_pdf_factura)}}).filter(row=>row.estado!=='ANULADA'&&row.estado!=='ANULADO'&&(row.valor||row.saldo||row.valor_pagado||row.nota_credito))}
async function loadAccounts(){try{const rows=await loadSheet('ESTADO_CUENTA');const normalized=normalizeAccounts(rows);if(normalized.length)return normalized}catch(err){}return normalizeAccounts(localDataRows('cuentas'))}
// Lo que se manda al backend como "usuario". El token es lo unico que el
// servidor cree: el rol que vaya aqui es solo informativo.
function usuarioParaApi(){const base=window.ALTITUD_PERMISOS?ALTITUD_PERMISOS.getCurrentUser():{};return Object.assign({},base,{token:window.ALTITUD_AUTH?ALTITUD_AUTH.token():'',usuario:window.ALTITUD_AUTH&&ALTITUD_AUTH.usuario()?ALTITUD_AUTH.usuario().usuario:''})}
async function submitRecord(sheetName,record){if(!ALTITUD.appsScriptUrl)throw new Error('Apps Script no configurado');const user=usuarioParaApi();const response=await fetch(ALTITUD.appsScriptUrl,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({sheet:sheetName,record,user})});if(!response.ok)throw new Error(`Apps Script respondio ${response.status}`);const result=await response.json();if(result&&result.ok===false)throw new Error(text(result.error).replace(/^Error:\s*/i,''));return result}
/* Guarda varias filas de un golpe. Una llamada por fila es lo que dejaba la
   guia de remision a medias: veintitres viajes seguidos, y el que fallaba se
   llevaba a todos los que venian detras. Devuelve el detalle fila por fila
   para que la pantalla pueda decir cual no entro en vez de callarselo. */
async function submitRecords(sheetName,records){
  if(!ALTITUD.appsScriptUrl)throw new Error('Apps Script no configurado');
  if(!records.length)return{ok:true,guardados:0,resultados:[]};
  const user=usuarioParaApi();
  const response=await fetch(ALTITUD.appsScriptUrl,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:'guardarLote',sheet:sheetName,records,user})});
  if(!response.ok)throw new Error(`Apps Script respondio ${response.status}`);
  const result=await response.json();
  if(result&&result.ok===false)throw new Error(text(result.error).replace(/^Error:\s*/i,''));
  const fallidas=(result.resultados||[]).filter(r=>!r.ok);
  if(fallidas.length)throw new Error(`${fallidas.length} de ${records.length} no se guardaron: ${fallidas.map(f=>f.id).join(', ')}`);
  return result;
}

function renderRows(tbody,rows,columns,emptyText='Sin registros.'){if(!tbody)return;tbody.innerHTML=rows.length?rows.map(row=>`<tr>${columns.map(col=>`<td>${col(row)}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${columns.length}">${emptyText}</td></tr>`}
function setStatus(message){const el=$('status');if(el)el.textContent=message}

async function deleteSheetRecord(sheetName,idField,idValue){if(!ALTITUD.appsScriptUrl)throw new Error('Apps Script no configurado');const user=usuarioParaApi();await fetch(ALTITUD.appsScriptUrl,{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:'deleteRecord',sheet:sheetName,idField,idValue,user})})}


function normalizarVariedad(valor){return normalizeVariety(valor)}
function normalizarNumero(valor){return asNumber(valor)}
function normalizarFecha(valor){const raw=text(valor);if(!raw)return'';const ec=raw.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);if(ec)return`${ec[3]}-${ec[2].padStart(2,'0')}-${ec[1].padStart(2,'0')}`;const d=new Date(raw.includes('T')?raw:`${raw}T00:00:00`);return Number.isNaN(d.getTime())?raw:d.toISOString().slice(0,10)}
function normalizarMedida(valor){const v=text(valor).toUpperCase().replace(/\s+/g,'');if(!v)return'';if(['NACIONAL','NAC','NAC.','N'].includes(v))return'NACIONAL';const n=v.replace(/CM|CMS|CENTIMETROS|CENTIMETRO/g,'').replace(/[^0-9]/g,'');if(ALTITUD.medidasComerciales.includes(n))return n;return v}
function medidaLabel(medida){const m=normalizarMedida(medida);return m==='NACIONAL'?'Nacional':m?`${m} cm`:''}
function stockKey(variedad,medida){return `${normalizarVariedad(variedad)}|${normalizarMedida(medida)}`}
function isoWeekAltitud(dateText){const d=new Date(`${normalizarFecha(dateText)}T00:00:00`);if(Number.isNaN(d.getTime()))return 0;d.setDate(d.getDate()+4-(d.getDay()||7));const yearStart=new Date(d.getFullYear(),0,1);return Math.ceil((((d-yearStart)/86400000)+1)/7)}
function coldRoomState(procesado,vendido,minimo=500){if(vendido>procesado)return'INCONSISTENCIA';const stock=Math.max(0,procesado-vendido);if(stock===0)return'AGOTADO';if(stock<=minimo)return'BAJO STOCK';return'DISPONIBLE'}
// El cuarto frio arranca en su propia fecha, aparte de la del control de
// calidad, que gobierna otras reglas. Antes de esta fecha hubo flor vendida
// sin parte cargado en el sistema, y ese arrastre dejaba el inventario en rojo
// permanente sin reflejar lo que de verdad hay en el cuarto.
// Saldo de apertura: la flor que ya estaba en el cuarto el dia del encerado y
// cuyo control quedo del otro lado de la fecha de arranque. Vive en la hoja
// CUARTO_FRIO con origen SALDO_APERTURA, para que se pueda ver y corregir sin
// tocar el codigo. Cada pagina que calcula stock la carga antes de calcular.
let ALTITUD_SALDO_APERTURA=[];
function setSaldoAperturaCuartoFrio(rows){ALTITUD_SALDO_APERTURA=(rows||[]).filter(row=>text(row.origen).toUpperCase()==='SALDO_APERTURA')}
async function loadSaldoAperturaCuartoFrio(){try{setSaldoAperturaCuartoFrio(await loadSheet(ALTITUD.sheets.cuartoFrio))}catch(err){setSaldoAperturaCuartoFrio([])}return ALTITUD_SALDO_APERTURA}
function inicioCuartoFrio(){return (window.ALTITUD&&(ALTITUD.coldRoomStartDate||ALTITUD.qualityCutoverDate))||''}
function expandProcessedByMeasure(rows){const measures=[['70','tallos_70_aprobados'],['60','tallos_60_aprobados'],['55','tallos_55_aprobados'],['50','tallos_50_aprobados'],['NACIONAL','nacional_aprobado']];const out=[];normalizeQuality(rows).forEach(row=>{const variedad=normalizarVariedad(row.variedad);const fecha=normalizarFecha(row.fecha_proceso)||normalizarFecha(row.fecha_control);if(!variedad||!fecha||fecha<inicioCuartoFrio()||!['APROBADO','AJUSTADO'].includes(row.estado_calidad))return;measures.forEach(([medida,field])=>{const tallos=asNumber(row[field]);if(tallos>0)out.push({fecha,fecha_proceso:row.fecha_proceso,semana:row.semana,variedad,medida,tallos_procesados:tallos,observacion:text(row.observaciones),id:text(row.id_control_calidad),id_poscosecha:text(row.id_poscosecha),origen:'CONTROL_CALIDAD'});});});return agregarSaldoApertura(out)}
function agregarSaldoApertura(out){ALTITUD_SALDO_APERTURA.forEach(row=>{const variedad=normalizarVariedad(row.variedad);const medida=normalizarMedida(row.medida_cm||row.medida);const tallos=asNumber(row.tallos_procesados);if(!variedad||!medida||tallos<=0)return;const fecha=normalizarFecha(row.fecha_corte)||inicioCuartoFrio();out.push({fecha,fecha_proceso:fecha,semana:asNumber(row.semana)||isoWeekAltitud(fecha),variedad,medida,tallos_procesados:tallos,observacion:text(row.observaciones)||'Saldo de apertura',id:`APERTURA-${variedad}-${medida}`})});return out}
function expandSalesByMeasure(rows){return normalizeSales(rows||[]).map(row=>({fecha:normalizarFecha(row.fecha),semana:asNumber(row.semana)||isoWeekAltitud(row.fecha),siembra:text(row.siembra||row.bloque),variedad:normalizarVariedad(row.variedad),medida:normalizarMedida(row.medida_cm||row.medida),tallos_vendidos:asNumber(row.tallos),cliente:text(row.cliente),vendedor:text(row.vendedor),id:text(row.id_venta),estado:text(row.estado||'VENDIDO').toUpperCase()})).filter(row=>row.variedad&&row.medida&&row.tallos_vendidos&&row.fecha>=inicioCuartoFrio()&&row.estado!=='ANULADO'&&row.estado!=='ELIMINADO')}
function closeNationalStockWhenDownloaded(rows){return rows}
function inColdRoomFilter(row,filters={}){const fecha=normalizarFecha(row.fecha);if(filters.desde&&fecha&&fecha<filters.desde)return false;if(filters.hasta&&fecha&&fecha>filters.hasta)return false;if(filters.semana&&asNumber(row.semana)!==asNumber(filters.semana))return false;if(filters.mes&&fecha){const d=new Date(`${fecha}T00:00:00`);if((d.getMonth()+1)!==asNumber(filters.mes))return false}if(filters.variedad&&normalizarVariedad(row.variedad)!==normalizarVariedad(filters.variedad))return false;if(filters.medida&&normalizarMedida(row.medida)!==normalizarMedida(filters.medida))return false;return true}
function calculateColdRoomStock(processedRows=[],salesRows=[],filters={}){const minimo=asNumber(filters.minimo)||500;const processed=expandProcessedByMeasure(processedRows).filter(row=>isOfficialVariety(row.variedad)&&inColdRoomFilter(row,filters));const sales=expandSalesByMeasure(salesRows).filter(row=>isOfficialVariety(row.variedad)&&inColdRoomFilter(row,filters));const map=new Map();const ensure=(variedad,medida)=>{const key=stockKey(variedad,medida);if(!map.has(key))map.set(key,{variedad:normalizarVariedad(variedad),medida:normalizarMedida(medida),procesadoUtil:0,vendido:0,stockDisponible:0,porcentajeVendido:0,estado:'AGOTADO'});return map.get(key)};processed.forEach(row=>ensure(row.variedad,row.medida).procesadoUtil+=row.tallos_procesados);sales.forEach(row=>ensure(row.variedad,row.medida).vendido+=row.tallos_vendidos);// Una venta solo puede salir de flor liberada en o antes de su fecha. Antes el
// reparto no miraba fechas: una venta del 07/10 se comia un lote aprobado el
// 13/10 y dejaba en cero flor que si estaba en el cuarto frio.
const detailMap=new Map();
processed.forEach(row=>{const key=[row.fecha,row.semana,row.variedad,row.medida].join('|');if(!detailMap.has(key))detailMap.set(key,{fecha:row.fecha,semana:row.semana,siembra:row.siembra,variedad:row.variedad,medida:row.medida,procesado:0,vendido:0,stockDisponible:0,observacion:row.observacion});detailMap.get(key).procesado+=row.tallos_procesados});
const lotesPorKey={};
Array.from(detailMap.values()).forEach(row=>{const key=stockKey(row.variedad,row.medida);(lotesPorKey[key]=lotesPorKey[key]||[]).push(row)});
Object.values(lotesPorKey).forEach(lista=>lista.sort((a,b)=>normalizarFecha(a.fecha).localeCompare(normalizarFecha(b.fecha))));
const ventasPorKey={};
sales.forEach(row=>{const key=stockKey(row.variedad,row.medida);(ventasPorKey[key]=ventasPorKey[key]||[]).push({fecha:normalizarFecha(row.fecha),tallos:asNumber(row.tallos_vendidos)})});
Object.values(ventasPorKey).forEach(lista=>lista.sort((a,b)=>a.fecha.localeCompare(b.fecha)));
// faltante = lo vendido que nunca tuvo un lote aprobado detras a esa fecha. No
// se descuenta de lotes posteriores: esa flor si esta en el cuarto.
const stockPorKey={};const faltantePorKey={};
Array.from(new Set(Object.keys(lotesPorKey).concat(Object.keys(ventasPorKey)))).forEach(key=>{
  const lotes=lotesPorKey[key]||[];const ventas=ventasPorKey[key]||[];let faltante=0;
  ventas.forEach(venta=>{let resta=venta.tallos;
    for(const lote of lotes){if(resta<=0)break;if(normalizarFecha(lote.fecha)>venta.fecha)break;
      const libre=lote.procesado-lote.vendido;if(libre<=0)continue;
      const toma=Math.min(libre,resta);lote.vendido+=toma;resta-=toma}
    if(resta>0)faltante+=resta});
  stockPorKey[key]=lotes.reduce((a,l)=>a+Math.max(0,l.procesado-l.vendido),0);
  faltantePorKey[key]=faltante;});
const detalle=Array.from(detailMap.values()).map(row=>{row.stockDisponible=Math.max(0,row.procesado-row.vendido);row.estado=coldRoomState(row.procesado,row.vendido,minimo);return row}).sort((a,b)=>text(b.fecha).localeCompare(text(a.fecha))||a.variedad.localeCompare(b.variedad));
let porVariedadMedida=closeNationalStockWhenDownloaded(Array.from(map.values()).map(row=>{const clave=stockKey(row.variedad,row.medida);const faltante=faltantePorKey[clave]||0;const disponible=stockPorKey[clave]!==undefined?stockPorKey[clave]:Math.max(0,row.procesadoUtil-row.vendido);return{...row,stockDisponible:disponible,stockReal:row.procesadoUtil-row.vendido,faltante,porcentajeVendido:row.procesadoUtil?row.vendido/row.procesadoUtil:0,estado:faltante>0?'INCONSISTENCIA':coldRoomState(row.procesadoUtil,row.procesadoUtil-disponible,minimo)}}));if(filters.estado)porVariedadMedida=porVariedadMedida.filter(row=>row.estado===text(filters.estado).toUpperCase());if(filters.soloDisponibles)porVariedadMedida=porVariedadMedida.filter(row=>row.estado==='DISPONIBLE');if(filters.soloBajoStock)porVariedadMedida=porVariedadMedida.filter(row=>row.estado==='BAJO STOCK');if(filters.soloAgotados)porVariedadMedida=porVariedadMedida.filter(row=>row.estado==='AGOTADO');porVariedadMedida.sort((a,b)=>a.variedad.localeCompare(b.variedad)||a.medida.localeCompare(b.medida));const varietyMap=new Map();porVariedadMedida.forEach(row=>{if(!varietyMap.has(row.variedad))varietyMap.set(row.variedad,{variedad:row.variedad,procesadoUtil:0,vendido:0,stockDisponible:0,estado:'AGOTADO'});const v=varietyMap.get(row.variedad);v.procesadoUtil+=row.procesadoUtil;v.vendido+=row.vendido;v.stockDisponible+=row.stockDisponible;if(row.estado==='INCONSISTENCIA')v.estado='INCONSISTENCIA';else if(v.estado!=='INCONSISTENCIA'&&row.stockDisponible>0)v.estado='DISPONIBLE'});const porVariedad=Array.from(varietyMap.values()).map(row=>({...row,porcentajeVendido:row.procesadoUtil?row.vendido/row.procesadoUtil:0,estado:row.estado==='INCONSISTENCIA'?'INCONSISTENCIA':coldRoomState(row.procesadoUtil,row.vendido,minimo)}));const resumen={procesadoUtil:porVariedadMedida.reduce((a,r)=>a+r.procesadoUtil,0),vendido:porVariedadMedida.reduce((a,r)=>a+r.vendido,0),stockDisponible:porVariedadMedida.reduce((a,r)=>a+r.stockDisponible,0),variedadesDisponibles:porVariedad.filter(r=>r.stockDisponible>0).length,variedadesAgotadas:porVariedad.filter(r=>r.estado==='AGOTADO').length,variedadesBajoStock:porVariedadMedida.filter(r=>r.estado==='BAJO STOCK').length};const alertas=[];porVariedadMedida.forEach(row=>{if(row.estado==='INCONSISTENCIA')alertas.push({tipo:'bad',mensaje:`Venta supera inventario aprobado para ${row.variedad} ${medidaLabel(row.medida)}.`});if(row.estado==='AGOTADO')alertas.push({tipo:'bad',mensaje:`${row.variedad} ${medidaLabel(row.medida)} agotado.`});if(row.estado==='BAJO STOCK')alertas.push({tipo:'warn',mensaje:`Bajo stock en ${row.variedad} ${medidaLabel(row.medida)}: ${fmtInt(row.stockDisponible)} tallos.`});});return{resumen,porVariedad,porVariedadMedida,detalle,alertas,processed,sales}}
function getStockForSale(stockData,variedad,medida){const data=stockData?.porVariedadMedida?stockData:calculateColdRoomStock(stockData?.quality||[],stockData?.sales||[]);const row=(data.porVariedadMedida||[]).find(r=>r.variedad===normalizarVariedad(variedad)&&r.medida===normalizarMedida(medida));return row||{variedad:normalizarVariedad(variedad),medida:normalizarMedida(medida),procesadoUtil:0,vendido:0,stockDisponible:0,estado:'AGOTADO'}}
function otherMeasureSuggestions(stockData,variedad,medida){const v=normalizarVariedad(variedad),m=normalizarMedida(medida);return(stockData.porVariedadMedida||[]).filter(r=>r.variedad===v&&r.medida!==m&&r.stockDisponible>0)}

function isOfficialVariety(variedad){return ALTITUD.variedades.includes(normalizarVariedad(variedad))}

// --- Inventario de quimicos: kardex ----------------------------------------
// Un kardex no guarda el saldo: lo calcula recorriendo los movimientos en orden.
// Es la misma decision que en el cuarto frio, y por la misma razon: si el saldo
// viviera en una celda, dos escrituras a la vez lo dejarian mintiendo y nadie se
// enteraria. Aqui el saldo es siempre una consecuencia de lo que paso.
const ALTITUD_MOV_ENTRADA=['SALDO_INICIAL','COMPRA','DEVOLUCION','AJUSTE_ENTRADA'];
const ALTITUD_MOV_SALIDA=['APLICACION','SALIDA','MERMA','AJUSTE_SALIDA'];
const ALTITUD_MOV_TIPOS=[...ALTITUD_MOV_ENTRADA,...ALTITUD_MOV_SALIDA];
const ALTITUD_MOV_ETIQUETA={SALDO_INICIAL:'Saldo inicial',COMPRA:'Compra',DEVOLUCION:'Devolucion a bodega',AJUSTE_ENTRADA:'Ajuste por conteo (sobra)',APLICACION:'Aplicacion',SALIDA:'Salida de bodega',MERMA:'Merma',AJUSTE_SALIDA:'Ajuste por conteo (falta)'};
const ALTITUD_CATEGORIAS_ARTICULO=['FUNGICIDA','INSECTICIDA','FIJADORES','BIOESTIMULANTES'];

function esEntradaInventario(tipo){return ALTITUD_MOV_ENTRADA.includes(text(tipo).toUpperCase())}
function esSalidaInventario(tipo){return ALTITUD_MOV_SALIDA.includes(text(tipo).toUpperCase())}
function etiquetaMovimiento(tipo){const t=text(tipo).toUpperCase();return ALTITUD_MOV_ETIQUETA[t]||t||'-'}

function normalizarArticulo(row={}){
  const unidad=text(row.unidad).toLowerCase()||'cc';
  return{
    id_articulo:text(row.id_articulo),
    categoria:text(row.categoria).toUpperCase(),
    nombre:text(row.nombre).toUpperCase(),
    ingrediente_activo:text(row.ingrediente_activo).toUpperCase(),
    presentacion:text(row.presentacion).toUpperCase(),
    // Cuanto trae el envase en unidad base: una funda de 1 kg son 1000 gr. Sin
    // esto habria que comprar "2,5 fundas" en vez de "2500 gr".
    contenido:asNumber(row.contenido),
    unidad,
    dosis_sugerida:text(row.dosis_sugerida),
    reingreso_horas:asNumber(row.reingreso_horas),
    stock_minimo:asNumber(row.stock_minimo),
    estado:text(row.estado).toUpperCase()||'ACTIVO',
    observaciones:text(row.observaciones),
    creado_en:text(row.creado_en),
    origen:text(row.origen)
  };
}

function normalizarMovimientoInventario(row={}){
  const tipo=text(row.tipo).toUpperCase();
  return{
    id_movimiento:text(row.id_movimiento),
    fecha:normalizarFecha(row.fecha),
    hora:text(row.hora),
    id_articulo:text(row.id_articulo),
    articulo:text(row.articulo).toUpperCase(),
    categoria:text(row.categoria).toUpperCase(),
    tipo,
    cantidad:Math.abs(asNumber(row.cantidad)),
    unidad:text(row.unidad).toLowerCase(),
    costo_unitario:asNumber(row.costo_unitario),
    costo_total:asNumber(row.costo_total),
    lote:text(row.lote),
    caducidad:normalizarFecha(row.caducidad),
    documento:text(row.documento),
    proveedor:text(row.proveedor).toUpperCase(),
    id_aplicacion:text(row.id_aplicacion),
    responsable:text(row.responsable).toUpperCase(),
    motivo:text(row.motivo),
    estado:text(row.estado).toUpperCase()||'REGISTRADO',
    observaciones:text(row.observaciones),
    creado_en:text(row.creado_en),
    origen:text(row.origen)
  };
}

function movimientosVivos(rows){
  return (rows||[]).map(normalizarMovimientoInventario)
    .filter(m=>m.id_articulo&&m.cantidad>0&&ALTITUD_MOV_TIPOS.includes(m.tipo)&&!['ANULADO','ELIMINADO'].includes(m.estado))
    .sort((a,b)=>a.fecha.localeCompare(b.fecha)||text(a.hora).localeCompare(text(b.hora))||text(a.creado_en).localeCompare(text(b.creado_en)));
}

// Promedio ponderado: cada entrada con precio recalcula el costo al que sale
// todo lo demas. Lo que ya estaba en bodega sin costo conocido NO diluye el
// promedio; se revaloriza al precio de esa compra. Si no, un saldo inicial de
// 100 en cero mas una compra de 200 a 1,35 daria 0,90, que no es el costo de
// nada. Cuando cargues los costos de apertura esto deja de hacer falta.
function kardexArticulo(movimientos,idArticulo){
  const lineas=[];let saldo=0,valor=0,promedio=0;
  movimientos.filter(m=>m.id_articulo===idArticulo).forEach(m=>{
    let entra=0,sale=0;
    if(esEntradaInventario(m.tipo)){
      const costo=m.costo_unitario||(m.cantidad?m.costo_total/m.cantidad:0);
      if(costo>0&&valor<=0&&saldo>0)valor=saldo*costo;
      entra=m.cantidad*costo;
      saldo+=m.cantidad;valor+=entra;
    }else{
      sale=m.cantidad*promedio;
      saldo-=m.cantidad;valor=Math.max(0,valor-sale);
    }
    promedio=saldo>0?valor/saldo:0;
    if(saldo<=0)valor=0;
    lineas.push({...m,entra,sale,saldo,promedio,valor});
  });
  return{lineas,saldo,promedio,valor};
}

function saldosInventario(articulos,movimientos){
  const movs=movimientosVivos(movimientos);
  return (articulos||[]).map(normalizarArticulo).filter(a=>a.id_articulo).map(a=>{
    const k=kardexArticulo(movs,a.id_articulo);
    const envases=a.contenido>0?k.saldo/a.contenido:0;
    return{...a,saldo:k.saldo,costo_promedio:k.promedio,valor:k.valor,envases,
      bajo_minimo:a.stock_minimo>0&&k.saldo<a.stock_minimo,
      agotado:k.saldo<=0,
      movimientos:k.lineas.length};
  });
}

// La dosis se escribe como la dice la etiqueta: "0,4 gr/l", "1 cc/l". De ahi
// salen el numero y la unidad, y el consumo es dosis por litros de agua.
function partirDosis(valor){
  const limpio=text(valor).toLowerCase().replace(/\s+/g,'');
  const m=limpio.match(/^([\d.,]+)(gr|g|cc|ml)?\/?l?$/);
  if(!m)return{cantidad:0,unidad:''};
  return{cantidad:asNumber(m[1]),unidad:(m[2]==='g'?'gr':m[2]==='ml'?'cc':m[2])||''};
}
function consumoPorDosis(dosis,litrosAgua){
  const d=typeof dosis==='object'?dosis:partirDosis(dosis);
  return Math.round(d.cantidad*asNumber(litrosAgua)*100)/100;
}
function envasesATexto(articulo,cantidad){
  const contenido=asNumber(articulo&&articulo.contenido);
  if(!contenido)return '';
  const envases=asNumber(cantidad)/contenido;
  return `${envases.toLocaleString('es-EC',{maximumFractionDigits:2})} x ${articulo.presentacion}`;
}
// El reingreso es la hora a la que se puede volver a entrar al invernadero. De
// una aplicacion con varios productos manda el mas restrictivo.
function reingresoHasta(fecha,hora,horas){
  const h=asNumber(horas);if(!h||!fecha)return '';
  const base=new Date(`${fecha}T${text(hora)||'06:00'}:00`);
  if(isNaN(base))return '';
  base.setHours(base.getHours()+h);
  return `${base.toISOString().slice(0,10)} ${base.toTimeString().slice(0,5)}`;
}
