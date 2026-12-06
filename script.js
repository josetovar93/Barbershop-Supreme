const horaApertura = "08:00";
    const horaCierre = "19:00";
    const bloqueMinimo = 15; 

    
    const fotosBarberos = {
   walter: "assets/walter.jpg",
    jhonny: "assets/jhonny.jpg"
    };

    // Array que se sincroniza automáticamente con Firebase  

let citasReservadas = [];

// Bloqueios criados no painel admin (folgas, almoço, ausências)
let bloqueiosAtivos = [];


const formulario = document.getElementById('formulario');

const inputNombre = document.getElementById('nombre');
const inputTelefono = document.getElementById('telefono');
const inputFecha = document.getElementById('fecha');

const selectServicio = document.getElementById('servicio');
const selectBarbero = document.getElementById('barbero');
const selectHorario = document.getElementById('horario');

const contenedorFoto = document.getElementById('contenedor-foto-barbero');
const fotoBarbero = document.getElementById('foto-barbero');

const notificacion = document.getElementById('notificacion');
const textoNotificacion = document.getElementById('notificacion-mensaje');
const btnWhatsapp = document.getElementById('btn-whatsapp-confirmar');

// Endereço que aparece no evento do calendário (troque pelo endereço real da barbearia)
const localBarberia = "Barbershop Supreme, Louveira - SP";

// Botões "Adicionar ao calendário": ficam num bloco logo abaixo do botão do WhatsApp
function crearBotonAviso(texto) {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'boton-whatsapp-aviso';   // reaproveita o estilo do botão do WhatsApp
    boton.textContent = texto;
    boton.style.border = 'none';
    boton.style.cursor = 'pointer';
    boton.style.fontFamily = 'inherit';
    return boton;
}

const bloqueCalendario = document.createElement('div');
bloqueCalendario.style.display = 'none';
bloqueCalendario.style.flexDirection = 'column';
bloqueCalendario.style.alignItems = 'center';

const btnGoogle = crearBotonAviso('Adicionar ao Google Agenda 📅');
const btnCalendario = crearBotonAviso('Apple / Outlook (.ics)');

bloqueCalendario.append(btnGoogle, btnCalendario);
btnWhatsapp.insertAdjacentElement('afterend', bloqueCalendario);


// Recalcular horarios automáticamente
selectServicio.addEventListener('change', calcularHorariosDisponibles);
selectBarbero.addEventListener('change', calcularHorariosDisponibles);
inputFecha.addEventListener('change', calcularHorariosDisponibles);
selectBarbero.addEventListener('change', mostrarFotoBarbero);
formulario.addEventListener('submit', registrarCita);

btnWhatsapp.addEventListener('click', () => {
    setTimeout(ocultarAvisoExito, 9000);
});


// FIREBASE - SINCRONIZACIÓN EN TIEMPO REAL


if (window.onSnapshot && window.collection && window.db) {

    window.onSnapshot(
        window.collection(window.db, "citas"),

        (snapshot) => {

            citasReservadas = [];

            snapshot.forEach((doc) => {
                citasReservadas.push(doc.data());
            });

            console.log("Citas sincronizadas:", citasReservadas);

            calcularHorariosDisponibles();
        }

    
     );

   

} else {

    console.error("Firebase no está disponible.");

}


// FIREBASE - BLOQUEIOS (sincronização em tempo real)

if (window.onSnapshot && window.collection && window.db) {

    window.onSnapshot(
        window.collection(window.db, "bloqueios"),

        (snapshot) => {
            bloqueiosAtivos = [];
            snapshot.forEach((d) => bloqueiosAtivos.push(d.data()));
            calcularHorariosDisponibles();
        },

        (error) => console.error("Erro ao ler bloqueios:", error)
    );
}


function horaAMinutos(horaTexto) {

    const [h, m] = horaTexto.split(':').map(Number);

    return (h * 60) + m;

}

function minutosAHora(minutos) {

    const h = Math.floor(minutos / 60);
    const m = minutos % 60;

    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

}

function obtenerFechaHoy() {
    const hoy = new Date();
    const yyyy = hoy.getFullYear();
    const mm = String(hoy.getMonth() + 1).padStart(2, '0');
    const dd = String(hoy.getDate()).padStart(2, '0');

    return `${yyyy}-${mm}-${dd}`;



   

}

function formatearFechaAmigable(fechaTexto) {
    if (!fechaTexto) return "";

    const fechaObjeto = new Date(fechaTexto + 'T00:00:00');

    const opciones = {
        day: '2-digit',
        month: 'short', 
        year: 'numeric'
    };

    
    let fechaFormateada = new Intl.DateTimeFormat('pt-BR', opciones).format(fechaObjeto);
    
    fechaFormateada = fechaFormateada.replace(/\./g, '').replace(/ de /g, '-').replace(/ /g, '-');

    return fechaFormateada.toLowerCase();
}


function mostrarFotoBarbero() {

    const barberoSeleccionado = selectBarbero.value;

    if (
        barberoSeleccionado &&
        fotosBarberos[barberoSeleccionado]
    ) {

        fotoBarbero.src = fotosBarberos[barberoSeleccionado];

        contenedorFoto.classList.add('mostrar-foto');

    } else {

        contenedorFoto.classList.remove('mostrar-foto');

        fotoBarbero.src = "";

    }

}

// Devolve os horários livres ("08:00", "08:15"...) de um barbeiro numa data.
// É usada pelo painel de disponibilidade E pela lista de horários do formulário.
function obtenerHorariosLibres(barbero, fecha, duracion) {

    let minInicio = horaAMinutos(horaApertura);
    const minFin = horaAMinutos(horaCierre);

    // Se for hoje, começa no próximo bloco de 15 min depois de agora
    if (fecha === obtenerFechaHoy()) {
        const ahora = new Date();
        const minActual = (ahora.getHours() * 60) + ahora.getMinutes();

        if (minActual > minInicio) {
            minInicio = Math.ceil(minActual / bloqueMinimo) * bloqueMinimo;
        }
    }

    // Agendamentos do barbeiro + bloqueios dele (ou de "todos") nessa data
    const ocupados = [
        ...citasReservadas.filter(c => c.barbero === barbero && c.fecha === fecha),
        ...bloqueiosAtivos.filter(b => (b.barbero === barbero || b.barbero === "todos") && b.fecha === fecha)
    ]
        .filter(o => o.inicio && o.fin)
        .map(o => ({ inicio: horaAMinutos(o.inicio), fin: horaAMinutos(o.fin) }));

    const libres = [];

    for (let t = minInicio; t + duracion <= minFin; t += bloqueMinimo) {
        const choca = ocupados.some(o => t < o.fin && (t + duracion) > o.inicio);
        if (!choca) libres.push(minutosAHora(t));
    }

    return libres;
}


function avisarDomingo() {

    notificacion.classList.add('alerta-roja');

    mostrarAvisoExito(
        '<strong>Barbearia Fechada</strong><br>Não trabalhamos aos domingos. Por favor, selecione outro dia.',
        "#"
    );

    btnWhatsapp.style.display = 'none';
    bloqueCalendario.style.display = 'none';

    setTimeout(() => {
        notificacion.classList.remove('mostrar');
        notificacion.classList.remove('alerta-roja');
        btnWhatsapp.style.display = 'inline-block';
    }, 5000);
}


// PAINEL DE DISPONIBILIDADE: um cartão por barbeiro com os horários livres

const painelDisponibilidade = document.getElementById('painel-disponibilidade');

function renderizarDisponibilidade() {

    if (!painelDisponibilidade) return;

    const fecha = inputFecha.value;
    const duracion = parseInt(selectServicio.value);

    painelDisponibilidade.innerHTML = '';

    if (!fecha || !duracion) {
        painelDisponibilidade.innerHTML =
            '<p class="disp-vacio">Escolha um serviço e uma data para ver a disponibilidade.</p>';
        return;
    }

    // Se já escolheu um barbeiro, mostra só o cartão dele; senão, mostra todos
    const barberosAMostrar = fotosBarberos[selectBarbero.value]
        ? [selectBarbero.value]
        : Object.keys(fotosBarberos);

    barberosAMostrar.forEach((barbero) => {

        const libres = obtenerHorariosLibres(barbero, fecha, duracion);

        const tarjeta = document.createElement('div');
        tarjeta.className = libres.length ? 'disp-barbero' : 'disp-barbero disp-sin-horarios';

        const cabecera = document.createElement('div');
        cabecera.className = 'disp-cabecera';

        const foto = document.createElement('img');
        foto.src = fotosBarberos[barbero];
        foto.alt = barbero;

        const info = document.createElement('div');
        const nombre = document.createElement('strong');
        nombre.textContent = barbero;
        const estado = document.createElement('span');
        estado.textContent = libres.length
            ? `Disponível • próximo horário: ${libres[0]}`
            : 'Sem horários neste dia';

        info.append(nombre, estado);
        cabecera.append(foto, info);
        tarjeta.appendChild(cabecera);

        if (libres.length) {
            const grade = document.createElement('div');
            grade.className = 'disp-horarios';

            libres.forEach((hora) => {
                const boton = document.createElement('button');
                boton.type = 'button';
                boton.textContent = hora;
                boton.className = (selectBarbero.value === barbero && selectHorario.value === hora)
                    ? 'disp-hora activo'
                    : 'disp-hora';
                boton.addEventListener('click', () => elegirHorario(barbero, hora));
                grade.appendChild(boton);
            });

            tarjeta.appendChild(grade);
        }

        painelDisponibilidade.appendChild(tarjeta);
    });
}

// Clique num horário do painel: preenche barbeiro + horário no formulário
function elegirHorario(barbero, hora) {
    selectBarbero.value = barbero;
    mostrarFotoBarbero();
    calcularHorariosDisponibles();
    selectHorario.value = hora;
    renderizarDisponibilidade();
}


function calcularHorariosDisponibles() {

    // 1) Domingo = barbearia fechada
    if (inputFecha.value && new Date(inputFecha.value + 'T00:00:00').getDay() === 0) {
        avisarDomingo();
        inputFecha.value = "";
    }

    // 2) Atualiza o painel de disponibilidade
    renderizarDisponibilidade();

    // 3) Atualiza a lista de horários do formulário
    const servicio = selectServicio.value;
    const barbero = selectBarbero.value;
    const fecha = inputFecha.value;

    if (!servicio || !barbero || !fecha) {
        selectHorario.innerHTML = '<option value="">Selecione serviço, barbeiro e data</option>';
        return;
    }

    const horarioAnterior = selectHorario.value;
    const libres = obtenerHorariosLibres(barbero, fecha, parseInt(servicio));

    selectHorario.innerHTML = libres.length
        ? '<option value="">Selecione um horário</option>'
        : '<option value="">Sem horários disponíveis neste dia</option>';

    libres.forEach((hora) => {
        const opcion = document.createElement('option');
        opcion.value = hora;
        opcion.textContent = hora;
        selectHorario.appendChild(opcion);
    });

    // Mantém a escolha do cliente se o horário continuar livre
    if (libres.includes(horarioAnterior)) {
        selectHorario.value = horarioAnterior;
    }
}


// Primeiro dia aberto que ainda tenha horário (pula domingo e dia já encerrado)
function fechaInicial() {

    const d = new Date();
    const primerBarbero = Object.keys(fotosBarberos)[0];

    for (let i = 0; i < 7; i++) {
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

        if (d.getDay() !== 0 && obtenerHorariosLibres(primerBarbero, iso, 30).length > 0) {
            return iso;
        }
        d.setDate(d.getDate() + 1);
    }

    return obtenerFechaHoy();
}

// Estado inicial: corte de 30 min + primeira data com horários, para o painel já mostrar algo
function iniciarFormulario() {
    restringirCalendario();
    selectServicio.value = "30";
    inputFecha.value = fechaInicial();
    calcularHorariosDisponibles();
}


// ADICIONAR AO CALENDÁRIO (arquivo .ics com alarme de 30 min)

// Texto dentro de um .ics precisa escapar \ ; , e quebras de linha
function escaparICS(texto) {
    return String(texto)
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\r?\n/g, '\\n');
}

// "2026-12-07" + "10:00" -> "20261207T100000" (horário local, sem fuso)
function formatoICS(fecha, hora) {
    return fecha.replace(/-/g, '') + 'T' + hora.replace(':', '') + '00';
}

function esIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

// Abre a tela "Novo evento" do Google Agenda já preenchida (sem baixar arquivo)
function abrirGoogleAgenda(evento) {

    const parametros = new URLSearchParams({
        action: 'TEMPLATE',
        text: 'Barbershop Supreme - ' + evento.servicio,
        dates: formatoICS(evento.fecha, evento.inicio) + '/' + formatoICS(evento.fecha, evento.fin),
        details: 'Barbeiro: ' + evento.barbero + '\nHorário: ' + evento.inicio + ' hs',
        location: localBarberia,
        ctz: 'America/Sao_Paulo'
    });

    window.open('https://calendar.google.com/calendar/render?' + parametros.toString(), '_blank', 'noopener');
}

function descargarICS(evento) {

    const dtstamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

    const lineas = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Barbershop Supreme//Agendamento//PT-BR',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'BEGIN:VEVENT',
        `UID:${Date.now()}-${Math.random().toString(36).slice(2)}@barbershop-supreme`,
        `DTSTAMP:${dtstamp}`,
        `DTSTART:${formatoICS(evento.fecha, evento.inicio)}`,
        `DTEND:${formatoICS(evento.fecha, evento.fin)}`,
        `SUMMARY:${escaparICS('Barbershop Supreme - ' + evento.servicio)}`,
        `DESCRIPTION:${escaparICS('Barbeiro: ' + evento.barbero + '\nHorário: ' + evento.inicio + ' hs')}`,
        `LOCATION:${escaparICS(localBarberia)}`,
        'BEGIN:VALARM',
        'TRIGGER:-PT30M',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escaparICS('Seu horário na Barbershop Supreme é em 30 minutos')}`,
        'END:VALARM',
        'END:VEVENT',
        'END:VCALENDAR'
    ];

    // O padrão .ics exige quebra de linha \r\n
    const contenido = lineas.join('\r\n');

    // iPhone/iPad: abrir como "data:" faz o Safari mostrar a tela de adicionar ao Calendário
    if (esIOS()) {
        window.location.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(contenido);
        return;
    }

    const blob = new Blob([contenido], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'agendamento-barbershop-supreme.ics';
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}


// REGISTRAR CITA

async function registrarCita(e) {

    e.preventDefault();

    const nombre = inputNombre.value;

    const telefono = inputTelefono.value;

    const telefonoLimpio = telefono.replace(/\D/g, '');

    const regexTelefono = /^[0-9]{10,15}$/;

    if (!regexTelefono.test(telefonoLimpio)) {

        alert(`
            Por favor, digite um número válido.
           Apenas números entre 10 e 15 dígitos.
        `);

        return;

    }


    const horarioSeleccionado = selectHorario.value;

    if (!horarioSeleccionado) {

        alert("Selecione um horário disponível.");

        return;

    }

    const nombreServicio =
        selectServicio.options[
            selectServicio.selectedIndex
        ].text;

    const servicioMinutos =
        parseInt(selectServicio.value);

    const barbero = selectBarbero.value;

    const fecha = inputFecha.value;

    const horaInicio = horarioSeleccionado;

    const minutosInicio =
        horaAMinutos(horaInicio);

    const minutosFin =
        minutosInicio + servicioMinutos;

    const horaFin =
        minutosAHora(minutosFin);


    const nuevaCita = {

        cliente: nombre,

        telefono: telefonoLimpio,

        servicio: nombreServicio,

        barbero: barbero,

        fecha: fecha,

        inicio: horaInicio,

        fin: horaFin,

        fechaRegistro: new Date()

    };

    // GUARDAR EN FIREBASE
   

    try {

        if (
            window.addDoc &&
            window.collection &&
            window.db
        ) {

            await window.addDoc(

                window.collection(window.db, "citas"),

                nuevaCita

            );

            console.log("Agendamento salvo com sucesso.");

        } else {

            throw new Error(
                "Firebase no está inicializado."
            );

        }


        const telefonoBarberia = "5519995149370";

        const fechaAmigable =
            formatearFechaAmigable(fecha);

        const textoMensaje = `
BARBERSHOP SUPREME!

Gostaria de confirmar meu agendamento:

*Cliente:* ${nombre}
*Teléfone:* ${telefonoLimpio}
*serviço:* ${nombreServicio}
*Barbeiro:* ${barbero}
*Data:* ${fechaAmigable}
*Hora:* ${horaInicio} hs
`;

        const urlWhatsApp =
            `https://wa.me/${telefonoBarberia}?text=${encodeURIComponent(textoMensaje)}`;

        const mensajeProfesional = `
            <strong>¡perfeito, ${nombre}!</strong><br>Seu horário com
            
            <strong>${barbero}</strong>
            foi reservado para
            ${fechaAmigable}
           às ${horaInicio} hs.
        `;

        mostrarAvisoExito(
            mensajeProfesional,
            urlWhatsApp
        );

        // Botão do calendário com os dados deste agendamento
        const eventoCalendario = {
            servicio: nombreServicio.split(' (')[0],
            barbero: barbero,
            fecha: fecha,
            inicio: horaInicio,
            fin: horaFin
        };

        btnGoogle.onclick = () => abrirGoogleAgenda(eventoCalendario);
        btnCalendario.onclick = () => descargarICS(eventoCalendario);
        bloqueCalendario.style.display = 'flex';


        formulario.reset();

        iniciarFormulario();

        calcularHorariosDisponibles();

        contenedorFoto.classList.remove('mostrar-foto');

    } catch (error) {

        console.error(
            "Erro ao salvar agendamento.:",
            error
        );

        alert(`
           Ocorreu um erro ao salvar o agendamento no servidor. 
        `);

    }

}


function restringirCalendario() {

    inputFecha.min = obtenerFechaHoy();

}


function mostrarAvisoExito(mensaje, urlWhatsApp) {

    textoNotificacion.innerHTML = mensaje;

    btnWhatsapp.href = urlWhatsApp;

    notificacion.classList.add('mostrar');

    // Cerrar automáticamente
    setTimeout(() => {

        ocultarAvisoExito();

    }, 20000);

}


function ocultarAvisoExito() {

    notificacion.classList.remove('mostrar');

}




function efectoScroll() {

    const elementosAFiltrar = document.querySelectorAll(
        '.agendamiento h2, .campo, .boton'
    );

    const alturaLimiteHeader = 150;

    elementosAFiltrar.forEach((elemento) => {

        const posicionEfectiva =
            elemento.getBoundingClientRect().top;

        if (posicionEfectiva < alturaLimiteHeader) {

            elemento.style.opacity = "0";

            elemento.style.visibility = "hidden";

        } else {

            elemento.style.opacity = "1";

            elemento.style.visibility = "visible";

        }

    });

}



iniciarFormulario();