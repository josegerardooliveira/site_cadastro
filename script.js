import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
    getDatabase,
    ref,
    get,
    set,
    remove,
    onValue
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";

// Inicializa o Firebase Realtime Database
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// =========================================================
// FUNÇÕES AUXILIARES DE CPF E DATABASE
// =========================================================

function limparCPF(cpf) {
    return cpf.replace(/\D/g, "");
}

function aplicarMascaraCPF(valor) {
    let numeros = limparCPF(valor).slice(0, 11);
    numeros = numeros.replace(/(\d{3})(\d)/, "$1.$2");
    numeros = numeros.replace(/(\d{3})(\d)/, "$1.$2");
    numeros = numeros.replace(/(\d{3})(\d{1,2})$/, "$1-$2");
    return numeros;
}

function validarCPF(cpf) {
    const numeros = limparCPF(cpf);
    if (numeros.length !== 11 || /^(\d)\1{10}$/.test(numeros)) {
        return false;
    }

    let soma = 0;
    for (let i = 0; i < 9; i++) {
        soma += parseInt(numeros.charAt(i), 10) * (10 - i);
    }
    let resto = (soma * 10) % 11;
    if (resto === 10 || resto === 11) resto = 0;
    if (resto !== parseInt(numeros.charAt(9), 10)) return false;

    soma = 0;
    for (let i = 0; i < 10; i++) {
        soma += parseInt(numeros.charAt(i), 10) * (11 - i);
    }
    resto = (soma * 10) % 11;
    if (resto === 10 || resto === 11) resto = 0;
    return resto === parseInt(numeros.charAt(10), 10);
}

function referenciaCliente(cpfLimpo) {
    return ref(db, `clientes/${String(cpfLimpo)}`);
}

async function buscarClientePorCPF(cpfLimpo) {
    const snapshot = await get(referenciaCliente(cpfLimpo));
    return snapshot.exists() ? snapshot.val() : null;
}

async function salvarCliente(cliente) {
    await set(referenciaCliente(cliente.cpf), {
        cpf: String(cliente.cpf),
        nome: cliente.nome,
        endereco: cliente.endereco,
        cidade: cliente.cidade,
        uf: cliente.uf,
        atualizadoEm: Date.now()
    });
}

function mostrarMensagem(elemento, texto, tipo, acaoTexto = null, acaoCallback = null) {
    elemento.innerHTML = "";
    elemento.className = `mensagem ${tipo}`;

    const span = document.createElement("span");
    span.textContent = texto;
    elemento.appendChild(span);

    if (acaoTexto && acaoCallback) {
        const botao = document.createElement("button");
        botao.type = "button";
        botao.className = "btn-inline";
        botao.textContent = acaoTexto;
        botao.addEventListener("click", acaoCallback);
        elemento.appendChild(botao);
    }
}

function esconderMensagem(elemento) {
    elemento.className = "mensagem oculto";
    elemento.innerHTML = "";
}

// =========================================================
// PÁGINA DE CADASTRO (index.html)
// =========================================================

const formCadastro = document.getElementById("form-cadastro");

if (formCadastro) {
    const campoCPF = document.getElementById("cpf");
    const campoNome = document.getElementById("nome");
    const campoEndereco = document.getElementById("endereco");
    const campoCidade = document.getElementById("cidade");
    const campoUF = document.getElementById("uf");
    const btnLimpar = document.getElementById("btn-limpar");
    const btnSalvar = document.getElementById("btn-salvar");
    const tituloFormulario = document.getElementById("titulo-formulario");
    const caixaMensagem = document.getElementById("mensagem");

    let modoEdicao = false;

    campoCPF.addEventListener("input", function () {
        this.value = aplicarMascaraCPF(this.value);
    });

    function entrarModoEdicao(cliente) {
        modoEdicao = true;
        campoCPF.value = aplicarMascaraCPF(cliente.cpf);
        campoCPF.readOnly = true;
        campoNome.value = cliente.nome;
        campoEndereco.value = cliente.endereco;
        campoCidade.value = cliente.cidade;
        campoUF.value = cliente.uf;

        tituloFormulario.textContent = "Editar Cadastro de Cliente";
        btnSalvar.textContent = "Salvar Alterações";
        esconderMensagem(caixaMensagem);
    }

    function limparFormulario(manterMensagem = false) {
        formCadastro.reset();
        modoEdicao = false;
        campoCPF.readOnly = false;
        tituloFormulario.textContent = "Novo Cadastro de Cliente";
        btnSalvar.textContent = "Salvar";
        if (!manterMensagem) esconderMensagem(caixaMensagem);
    }

    const parametros = new URLSearchParams(window.location.search);
    const cpfEditar = parametros.get("editar");
    if (cpfEditar) {
        const clienteParaEditar = await buscarClientePorCPF(limparCPF(cpfEditar));
        if (clienteParaEditar) {
            entrarModoEdicao(clienteParaEditar);
        }
    }

    btnLimpar.addEventListener("click", function () {
        limparFormulario(false);
        campoCPF.focus();
    });

    formCadastro.addEventListener("submit", async function (evento) {
        evento.preventDefault();
        esconderMensagem(caixaMensagem);

        const cpfLimpo = limparCPF(campoCPF.value);
        const nome = campoNome.value.trim();
        const endereco = campoEndereco.value.trim();
        const cidade = campoCidade.value.trim();
        const uf = campoUF.value;

        if (!cpfLimpo || !nome || !endereco || !cidade || !uf) {
            mostrarMensagem(caixaMensagem, "Por favor, preencha todos os campos obrigatórios.", "erro");
            return;
        }

        if (!validarCPF(cpfLimpo)) {
            mostrarMensagem(caixaMensagem, "CPF inválido. Verifique os números digitados.", "erro");
            campoCPF.focus();
            return;
        }

        try {
            const existente = await buscarClientePorCPF(cpfLimpo);
            if (existente && !modoEdicao) {
                mostrarMensagem(
                    caixaMensagem,
                    "Este CPF já está cadastrado no Firebase. Deseja editar o cadastro existente?",
                    "aviso",
                    "Editar cadastro",
                    () => entrarModoEdicao(existente)
                );
                return;
            }

            await salvarCliente({ cpf: cpfLimpo, nome, endereco, cidade, uf });

            mostrarMensagem(
                caixaMensagem,
                modoEdicao ? "Cadastro atualizado ao vivo!" : "Cliente cadastrado com sucesso!",
                "sucesso"
            );
            limparFormulario(true);

            if (window.location.search) {
                window.history.replaceState({}, document.title, "index.html");
            }
        } catch (erro) {
            console.error(erro);
            mostrarMensagem(caixaMensagem, "Erro ao salvar no Firebase Realtime Database.", "erro");
        }
    });
}

// =========================================================
// PÁGINA DE CONSULTA (consulta.html) - ESCUTA AO VIVO
// =========================================================

const campoBuscaCPF = document.getElementById("busca-cpf");

if (campoBuscaCPF) {
    const btnBuscar = document.getElementById("btn-buscar");
    const caixaMensagemConsulta = document.getElementById("mensagem-consulta");
    const resultadoConsulta = document.getElementById("resultado-consulta");

    const resCPF = document.getElementById("res-cpf");
    const resNome = document.getElementById("res-nome");
    const resEndereco = document.getElementById("res-endereco");
    const resCidade = document.getElementById("res-cidade");
    const resUF = document.getElementById("res-uf");

    const btnEditar = document.getElementById("btn-editar");
    const btnExcluir = document.getElementById("btn-excluir");

    let cpfAtualConsultado = null;
    let cancelarEscuta = null;

    campoBuscaCPF.addEventListener("input", function () {
        this.value = aplicarMascaraCPF(this.value);
    });

    campoBuscaCPF.addEventListener("keydown", function (evento) {
        if (evento.key === "Enter") {
            evento.preventDefault();
            iniciarEscutaCPF();
        }
    });

    btnBuscar.addEventListener("click", iniciarEscutaCPF);

    function iniciarEscutaCPF() {
        esconderMensagem(caixaMensagemConsulta);
        resultadoConsulta.classList.add("oculto");
        cpfAtualConsultado = null;

        // Encerra o listener anterior antes de abrir outro
        if (typeof cancelarEscuta === "function") {
            cancelarEscuta();
            cancelarEscuta = null;
        }

        const cpfLimpo = limparCPF(campoBuscaCPF.value);
        if (!validarCPF(cpfLimpo)) {
            mostrarMensagem(caixaMensagemConsulta, "CPF inválido. Digite um CPF válido para consultar.", "erro");
            return;
        }

        // onValue atualiza os cards automaticamente quando outro usuário edita ou exclui
        cancelarEscuta = onValue(
            referenciaCliente(cpfLimpo),
            (snapshot) => {
                if (!snapshot.exists()) {
                    cpfAtualConsultado = null;
                    resultadoConsulta.classList.add("oculto");
                    mostrarMensagem(
                        caixaMensagemConsulta,
                        "Nenhum cliente encontrado com este CPF (ou foi removido ao vivo).",
                        "aviso",
                        "Cadastrar cliente",
                        () => { window.location.href = "index.html"; }
                    );
                    return;
                }

                const cliente = snapshot.val();
                cpfAtualConsultado = cliente.cpf;
                resCPF.textContent = aplicarMascaraCPF(cliente.cpf);
                resNome.textContent = cliente.nome;
                resEndereco.textContent = cliente.endereco;
                resCidade.textContent = cliente.cidade;
                resUF.textContent = cliente.uf;

                esconderMensagem(caixaMensagemConsulta);
                resultadoConsulta.classList.remove("oculto");
            },
            (erro) => {
                console.error(erro);
                mostrarMensagem(caixaMensagemConsulta, "Falha ao escutar o Firebase Realtime Database.", "erro");
            }
        );
    }

    btnEditar.addEventListener("click", function () {
        if (cpfAtualConsultado) {
            window.location.href = `index.html?editar=${cpfAtualConsultado}`;
        }
    });

    btnExcluir.addEventListener("click", async function () {
        if (!cpfAtualConsultado) return;

        const confirmou = confirm(
            `Tem certeza que deseja excluir o cliente de CPF ${aplicarMascaraCPF(cpfAtualConsultado)}?`
        );
        if (!confirmou) return;

        try {
            await remove(referenciaCliente(cpfAtualConsultado));
            if (typeof cancelarEscuta === "function") {
                cancelarEscuta();
                cancelarEscuta = null;
            }
            cpfAtualConsultado = null;
            resultadoConsulta.classList.add("oculto");
            campoBuscaCPF.value = "";
            mostrarMensagem(caixaMensagemConsulta, "Cliente excluído ao vivo.", "sucesso");
        } catch (erro) {
            console.error(erro);
            mostrarMensagem(caixaMensagemConsulta, "Erro ao excluir no Firebase.", "erro");
        }
    });
}
