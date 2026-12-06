let todasLasCitas = [];
let todosOsBloqueios = [];
let filtroBarberoActual = "todos";
let filtroFechaActual = "hoje";

// Evita que texto digitado por clientes seja executado como HTML (XSS)
function escaparHTML(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, (c) => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
}

// "13:30" -> 810 (minutos desde 00:00), facilita comparar horários
function horaAMinutos(horaTexto) {
    const [h, m] = String(horaTexto || '0:0').split(':').map(Number);
    return (h * 60) + (m || 0);
}

document.addEventListener('DOMContentLoaded', () => {
    const filtroBarbero = document.getElementById('filtro-barbero');
    const contadorCitas = document.getElementById('total-citas');

    const btnHoje = document.getElementById('btn-filtro-hoje');
    const btnAmanha = document.getElementById('btn-filtro-amanha');
    const btnTodos = document.getElementById('btn-filtro-todos');
    const inputBuscarFecha = document.getElementById('buscar-fecha-admin');

    // Elementos do bloqueio de horários
    const bloqBarbero = document.getElementById('bloq-barbero');
    const bloqFecha = document.getElementById('bloq-fecha');
    const bloqTipo = document.getElementById('bloq-tipo');
    const bloqInicio = document.getElementById('bloq-inicio');
    const bloqFin = document.getElementById('bloq-fin');
    const bloqMotivo = document.getElementById('bloq-motivo');
    const btnBloquear = document.getElementById('btn-bloquear');
    const listaBloqueios = document.getElementById('lista-bloqueios');

    function formatearFechaTabla(fechaTexto) {
        if (!fechaTexto || !fechaTexto.includes('-')) return fechaTexto;
        try {
            const fechaObjeto = new Date(fechaTexto + 'T00:00:00');
            const opciones = { day: '2-digit', month: 'short', year: 'numeric' };
            let fechaFormateada = new Intl.DateTimeFormat('pt-BR', opciones).format(fechaObjeto);
            fechaFormateada = fechaFormateada.replace(/\./g, '').replace(/ de /g, '-').replace(/ /g, '-');
            return fechaFormateada.toLowerCase();
        } catch (e) {
            return fechaTexto;
        }
    }

    function obtenerFechaString(desplazamiento = 0) {
        const d = new Date();
        d.setDate(d.getDate() + desplazamiento);
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }

    // ===== AGENDAMENTOS: escuta em tempo real =====
    if (window.db && window.collection && window.onSnapshot && window.query && window.orderBy) {
        const consultaOrdenada = window.query(window.collection(window.db, "citas"), window.orderBy("fecha", "asc"));

        window.onSnapshot(consultaOrdenada, (snapshot) => {
            todasLasCitas = [];
            snapshot.forEach((d) => {
                todasLasCitas.push({ id: d.id, ...d.data() });
            });
            aplicarFiltrosCombinados();
        });

        // ===== BLOQUEIOS: escuta em tempo real =====
        const consultaBloqueios = window.query(window.collection(window.db, "bloqueios"), window.orderBy("fecha", "asc"));

        window.onSnapshot(
            consultaBloqueios,
            (snapshot) => {
                todosOsBloqueios = [];
                snapshot.forEach((d) => {
                    todosOsBloqueios.push({ id: d.id, ...d.data() });
                });
                mostrarBloqueios();
            },
            (error) => console.error("Erro ao ler bloqueios:", error)
        );
    }

    function aplicarFiltrosCombinados() {
        let registradas = [...todasLasCitas];

        if (filtroBarberoActual !== "todos") {
            registradas = registradas.filter(cita => cita.barbero === filtroBarberoActual);
        }

        const hoyStr = obtenerFechaString(0);
        const amanhaStr = obtenerFechaString(1);

        if (filtroFechaActual === "hoje") {
            registradas = registradas.filter(cita => cita.fecha === hoyStr);
        } else if (filtroFechaActual === "amanha") {
            registradas = registradas.filter(cita => cita.fecha === amanhaStr);
        } else if (filtroFechaActual !== "todos") {
            registradas = registradas.filter(cita => cita.fecha === filtroFechaActual);
        }

        registradas.sort((a, b) => {
            const horaA = a.inicio || "00:00";
            const horaB = b.inicio || "00:00";
            return horaA.localeCompare(horaB);
        });

        mostrarCitasEnTabla(registradas);
    }

    function mostrarCitasEnTabla(citasFiltradas) {
        const listaCitasBodySeguro = document.getElementById('lista-citas-body');
        if (!listaCitasBodySeguro) return;

        listaCitasBodySeguro.innerHTML = '';
        if (contadorCitas) contadorCitas.textContent = citasFiltradas.length;

        if (citasFiltradas.length === 0) {
            listaCitasBodySeguro.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#888; padding: 20px;">Nenhum agendamento encontrado para este período.</td></tr>`;
            return;
        }

        citasFiltradas.forEach((cita) => {
            const fila = document.createElement('tr');
            const fechaAbreviada = formatearFechaTabla(cita.fecha);

            fila.innerHTML = `
                <td><strong>${escaparHTML(cita.cliente)}</strong></td>
                <td>${escaparHTML(cita.telefono)}</td>
                <td>${escaparHTML(cita.inicio)} hs - ${escaparHTML(cita.fin)} hs</td>
                <td>${escaparHTML(fechaAbreviada)}</td>
                <td>${escaparHTML(cita.barbero)}</td>
                <td>${escaparHTML(cita.servicio || 'No especificado')}</td>
                <td>
                    <button class="btn-eliminar" data-id="${escaparHTML(cita.id)}">Apagar ❌</button>
                </td>
            `;
            listaCitasBodySeguro.appendChild(fila);
        });

        asignarEventosEliminar();
    }

    // ===== BLOQUEIOS: lista =====
    function mostrarBloqueios() {
        if (!listaBloqueios) return;

        const hoje = obtenerFechaString(0);

        // Só mostra bloqueios de hoje em diante, em ordem de data e hora
        const ativos = todosOsBloqueios
            .filter(b => b.fecha >= hoje)
            .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.inicio || "").localeCompare(b.inicio || ""));

        listaBloqueios.innerHTML = '';

        if (ativos.length === 0) {
            listaBloqueios.innerHTML = `<tr><td colspan="5" style="text-align:center; color:#888; padding: 20px;">Nenhum bloqueio ativo.</td></tr>`;
            return;
        }

        ativos.forEach((b) => {
            const fila = document.createElement('tr');
            const barbeiro = b.barbero === 'todos' ? 'Todos os barbeiros' : escaparHTML(b.barbero);
            const periodo = b.tipo === 'dia'
                ? 'Dia inteiro'
                : `${escaparHTML(b.inicio)} hs - ${escaparHTML(b.fin)} hs`;

            fila.innerHTML = `
                <td><strong>${barbeiro}</strong></td>
                <td>${escaparHTML(formatearFechaTabla(b.fecha))}</td>
                <td>${periodo}</td>
                <td>${escaparHTML(b.motivo) || '—'}</td>
                <td>
                    <button class="btn-remover-bloqueio" data-id="${escaparHTML(b.id)}">Remover ❌</button>
                </td>
            `;
            listaBloqueios.appendChild(fila);
        });
    }

    // Um único "ouvinte" na tabela cobre todos os botões, mesmo os criados depois
    if (listaBloqueios) {
        listaBloqueios.addEventListener('click', async (e) => {
            const botao = e.target.closest('.btn-remover-bloqueio');
            if (!botao) return;

            if (!confirm("Remover este bloqueio? O horário voltará a aparecer disponível no formulário.")) return;

            try {
                await window.deleteDoc(window.doc(window.db, "bloqueios", botao.dataset.id));
            } catch (error) {
                console.error("Erro ao remover bloqueio:", error);
                alert("Não foi possível remover o bloqueio. Tente novamente.");
            }
        });
    }

    // ===== BLOQUEIOS: criar =====
    if (bloqFecha) bloqFecha.min = obtenerFechaString(0);

    function alternarCamposHorario() {
        const diaInteiro = bloqTipo.value === 'dia';
        bloqInicio.disabled = diaInteiro;
        bloqFin.disabled = diaInteiro;
        if (diaInteiro) {
            bloqInicio.value = '';
            bloqFin.value = '';
        }
    }

    if (bloqTipo && bloqInicio && bloqFin) {
        bloqTipo.addEventListener('change', alternarCamposHorario);
        alternarCamposHorario();
    }

    if (btnBloquear) {
        btnBloquear.addEventListener('click', async () => {
            const barbero = bloqBarbero.value;
            const fecha = bloqFecha.value;
            const tipo = bloqTipo.value;
            const motivo = bloqMotivo.value.trim();
            let inicio = bloqInicio.value;
            let fin = bloqFin.value;

            if (!fecha) {
                alert("Selecione a data do bloqueio.");
                return;
            }

            if (fecha < obtenerFechaString(0)) {
                alert("Não é possível bloquear uma data que já passou.");
                return;
            }

            if (tipo === 'dia') {
                inicio = '00:00';
                fin = '23:59';
            } else {
                if (!inicio || !fin) {
                    alert("Informe o horário de início e de fim.");
                    return;
                }
                if (horaAMinutos(fin) <= horaAMinutos(inicio)) {
                    alert("O horário final precisa ser maior que o inicial.");
                    return;
                }
            }

            // Avisa se já existem clientes agendados dentro do período bloqueado
            const conflitos = todasLasCitas.filter(c =>
                c.inicio && c.fin &&
                (barbero === 'todos' || c.barbero === barbero) &&
                c.fecha === fecha &&
                horaAMinutos(c.inicio) < horaAMinutos(fin) &&
                horaAMinutos(c.fin) > horaAMinutos(inicio)
            );

            if (conflitos.length > 0) {
                const resumo = conflitos
                    .map(c => `• ${c.cliente} (${c.inicio}-${c.fin}, ${c.barbero})`)
                    .join('\n');

                const seguir = confirm(
                    `Atenção: já existem ${conflitos.length} agendamento(s) nesse período:\n\n${resumo}\n\n` +
                    `O bloqueio NÃO cancela esses agendamentos. Deseja bloquear mesmo assim?`
                );
                if (!seguir) return;
            }

            btnBloquear.disabled = true;

            try {
                await window.addDoc(window.collection(window.db, "bloqueios"), {
                    barbero,
                    fecha,
                    tipo,
                    inicio,
                    fin,
                    motivo,
                    fechaRegistro: new Date()
                });

                bloqMotivo.value = '';
                bloqInicio.value = '';
                bloqFin.value = '';
                alert("Bloqueio criado com sucesso.");
            } catch (error) {
                console.error("Erro ao criar bloqueio:", error);
                alert("Não foi possível criar o bloqueio. Verifique as regras do Firestore e tente novamente.");
            } finally {
                btnBloquear.disabled = false;
            }
        });
    }

    // ===== Filtros =====
    if (filtroBarbero) {
        filtroBarbero.addEventListener('change', (e) => {
            filtroBarberoActual = e.target.value;
            aplicarFiltrosCombinados();
        });
    }

    function refrescarBotonesActivos(btnActivo) {
        [btnHoje, btnAmanha, btnTodos].forEach(btn => {
            if (btn) btn.classList.remove('activo');
        });
        if (btnActivo) btnActivo.classList.add('activo');
        if (btnActivo !== null && inputBuscarFecha) inputBuscarFecha.value = "";
    }

    if (btnHoje) {
        btnHoje.addEventListener('click', () => {
            filtroFechaActual = "hoje";
            refrescarBotonesActivos(btnHoje);
            aplicarFiltrosCombinados();
        });
    }

    if (btnAmanha) {
        btnAmanha.addEventListener('click', () => {
            filtroFechaActual = "amanha";
            refrescarBotonesActivos(btnAmanha);
            aplicarFiltrosCombinados();
        });
    }

    if (btnTodos) {
        btnTodos.addEventListener('click', () => {
            filtroFechaActual = "todos";
            refrescarBotonesActivos(btnTodos);
            aplicarFiltrosCombinados();
        });
    }

    if (inputBuscarFecha) {
        inputBuscarFecha.addEventListener('change', (e) => {
            if (e.target.value) {
                filtroFechaActual = e.target.value;
                refrescarBotonesActivos(null);
                aplicarFiltrosCombinados();
            }
        });
    }

    // ===== Excluir agendamento (escopo só na tabela de agendamentos) =====
    function asignarEventosEliminar() {
        const botones = document.querySelectorAll('#lista-citas-body .btn-eliminar');
        botones.forEach((boton) => {
            boton.addEventListener('click', async (e) => {
                const idDocumento = e.target.getAttribute('data-id');
                const confirmar = confirm("Você tem certeza que deseja cancelar e excluir permanentemente este agendamento da agenda?");
                if (confirmar) {
                    try {
                        await window.deleteDoc(window.doc(window.db, "citas", idDocumento));
                        alert("Agendamento removido do servidor com sucesso.");
                    } catch (error) {
                        console.error("Erro ao excluir agendamento:", error);
                    }
                }
            });
        });
    }
});