import {
  useId,
  type ChangeEvent,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";

import { CORES_DISCIPLINA, type CorDs } from "@/lib/cor-disciplina";

import { Icone } from "./base";
import { cx } from "./util";

interface IdsCampo {
  controle: string;
  ajuda: string;
  erro: string;
  bloqueio: string;
}

function useIdsCampo(id?: string): IdsCampo {
  const automatico = useId();
  const base = id ?? automatico;
  return { controle: base, ajuda: `${base}-ajuda`, erro: `${base}-erro`, bloqueio: `${base}-bloqueio` };
}

export interface CampoBaseProps {
  rotulo: ReactNode;
  id?: string;
  ajuda?: ReactNode;
  erro?: ReactNode;
  opcional?: boolean;
  bloqueado?: ReactNode;
  largura?: number | string;
  className?: string;
}

function descricoes(ids: IdsCampo, p: Pick<CampoBaseProps, "ajuda" | "erro" | "bloqueado">) {
  const lista = [p.erro && ids.erro, temMotivo(p.bloqueado) && ids.bloqueio, p.ajuda && ids.ajuda].filter(Boolean);
  return lista.length ? lista.join(" ") : undefined;
}

const temMotivo = (b: ReactNode) => b !== undefined && b !== null && b !== false && b !== true && b !== "";

function Rotulo({ htmlFor, rotulo, opcional }: { htmlFor: string; rotulo: ReactNode; opcional?: boolean }) {
  return (
    <label className="mz-campo-rotulo" htmlFor={htmlFor}>
      {rotulo}
      {opcional ? <span className="mz-campo-opcional"> (opcional)</span> : null}
    </label>
  );
}

export function MensagensCampo({ ids, ajuda, erro, bloqueado }: { ids: IdsCampo } & Pick<CampoBaseProps, "ajuda" | "erro" | "bloqueado">) {
  return (
    <>
      {erro ? (
        <span className="mz-campo-erro" id={ids.erro}>
          <Icone nome="circle-exclamation" tamanho={16} />
          {erro}
        </span>
      ) : null}
      {temMotivo(bloqueado) ? (
        <span className="mz-campo-ajuda" id={ids.bloqueio}>
          <Icone nome="lock" tamanho={14} />
          {bloqueado}
        </span>
      ) : null}
      {ajuda ? (
        <span className="mz-campo-ajuda" id={ids.ajuda}>
          {ajuda}
        </span>
      ) : null}
    </>
  );
}

function classesCampo(p: CampoBaseProps) {
  return cx("mz-campo", Boolean(p.erro) && "mz-campo--erro", Boolean(p.bloqueado) && "mz-campo--bloqueado", p.className);
}

const estiloLargura = (largura?: number | string) => (largura !== undefined ? { maxWidth: largura } : undefined);

export type TipoCampoTexto = "texto" | "email" | "numero" | "data" | "hora" | "url" | "telefone" | "senha";

const TIPOS: Record<TipoCampoTexto, string> = {
  texto: "text",
  email: "email",
  numero: "text",
  data: "date",
  hora: "time",
  url: "url",
  telefone: "tel",
  senha: "password",
};

type AtributosInput = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "id" | "type" | "value" | "defaultValue" | "onChange" | "className" | "style" | "readOnly"
>;

export type CampoTextoProps = CampoBaseProps &
  AtributosInput & {
    tipo?: TipoCampoTexto;
    valor?: string;
    aoMudar?: (valor: string) => void;
    valorInicial?: string | number;
    prefixo?: ReactNode;
    sufixo?: ReactNode;
    botao?: ReactNode;
  };

export function CampoTexto({
  rotulo,
  id,
  ajuda,
  erro,
  opcional,
  bloqueado,
  largura,
  className,
  tipo = "texto",
  valor,
  aoMudar,
  valorInicial,
  prefixo,
  sufixo,
  botao,
  ...resto
}: CampoTextoProps) {
  const ids = useIdsCampo(id);
  const travado = Boolean(bloqueado);
  return (
    <div className={classesCampo({ rotulo, erro, bloqueado, className })}>
      <Rotulo htmlFor={ids.controle} rotulo={rotulo} opcional={opcional} />
      <span className="mz-campo-caixa" style={estiloLargura(largura)}>
        {prefixo ? <span className="mz-campo-prefixo">{prefixo}</span> : null}
        <input
          inputMode={tipo === "numero" ? "numeric" : undefined}
          {...resto}
          id={ids.controle}
          className={cx("mz-campo-controle", tipo === "numero" && "mz-mono")}
          type={TIPOS[tipo]}
          value={aoMudar ? valor ?? "" : undefined}
          defaultValue={aoMudar ? undefined : valorInicial}
          onChange={aoMudar ? (e) => aoMudar(e.target.value) : undefined}
          readOnly={travado || undefined}
          aria-invalid={erro ? true : undefined}
          aria-describedby={descricoes(ids, { ajuda, erro, bloqueado })}
        />
        {sufixo ? <span className="mz-campo-sufixo">{sufixo}</span> : null}
        {botao}
        {travado ? (
          <span className="mz-campo-cadeado">
            <Icone nome="lock" tamanho={18} rotulo="Bloqueado" />
          </span>
        ) : null}
      </span>
      <MensagensCampo ids={ids} ajuda={ajuda} erro={erro} bloqueado={bloqueado} />
    </div>
  );
}

type AtributosArea = Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  "id" | "value" | "defaultValue" | "onChange" | "className" | "style" | "readOnly"
>;

export type CampoAreaProps = CampoBaseProps &
  AtributosArea & {
    valor?: string;
    aoMudar?: (valor: string) => void;
    valorInicial?: string;
    linhas?: number;
  };

export function CampoArea({
  rotulo,
  id,
  ajuda,
  erro,
  opcional,
  bloqueado,
  largura,
  className,
  valor,
  aoMudar,
  valorInicial,
  linhas = 3,
  ...resto
}: CampoAreaProps) {
  const ids = useIdsCampo(id);
  const travado = Boolean(bloqueado);
  return (
    <div className={classesCampo({ rotulo, erro, bloqueado, className })}>
      <Rotulo htmlFor={ids.controle} rotulo={rotulo} opcional={opcional} />
      <span className="mz-campo-caixa" style={estiloLargura(largura)}>
        <textarea
          {...resto}
          id={ids.controle}
          className="mz-campo-controle mz-campo-area"
          rows={linhas}
          value={aoMudar ? valor ?? "" : undefined}
          defaultValue={aoMudar ? undefined : valorInicial}
          onChange={aoMudar ? (e) => aoMudar(e.target.value) : undefined}
          readOnly={travado || undefined}
          aria-invalid={erro ? true : undefined}
          aria-describedby={descricoes(ids, { ajuda, erro, bloqueado })}
        />
        {travado ? (
          <span className="mz-campo-cadeado">
            <Icone nome="lock" tamanho={18} rotulo="Bloqueado" />
          </span>
        ) : null}
      </span>
      <MensagensCampo ids={ids} ajuda={ajuda} erro={erro} bloqueado={bloqueado} />
    </div>
  );
}

export interface OpcaoSelecao {
  valor: string;
  rotulo: string;
  desabilitada?: boolean;
}

export type CampoSelecaoProps = CampoBaseProps & {
  opcoes?: OpcaoSelecao[];
  grupos?: Array<{ rotulo: string; opcoes: OpcaoSelecao[] }>;
  name?: string;
  valor?: string;
  aoMudar?: (valor: string) => void;
  valorInicial?: string;
  placeholder?: string | null;
  required?: boolean;
  form?: string;
};

export function CampoSelecao({
  rotulo,
  id,
  ajuda,
  erro,
  opcional,
  bloqueado,
  largura,
  className,
  opcoes = [],
  grupos,
  name,
  valor,
  aoMudar,
  valorInicial,
  placeholder = "Escolha",
  required,
  form,
}: CampoSelecaoProps) {
  const ids = useIdsCampo(id);
  const travado = Boolean(bloqueado);
  return (
    <div className={classesCampo({ rotulo, erro, bloqueado, className })}>
      <Rotulo htmlFor={ids.controle} rotulo={rotulo} opcional={opcional} />
      <span className="mz-campo-caixa" style={estiloLargura(largura)}>
        <select
          id={ids.controle}
          name={name}
          form={form}
          className="mz-campo-controle mz-campo-select"
          value={aoMudar ? valor ?? "" : undefined}
          defaultValue={aoMudar ? undefined : valorInicial ?? (placeholder !== null ? "" : undefined)}
          onChange={aoMudar ? (e) => aoMudar(e.target.value) : undefined}
          required={required}
          disabled={travado || undefined}
          aria-invalid={erro ? true : undefined}
          aria-describedby={descricoes(ids, { ajuda, erro, bloqueado })}
        >
          {placeholder !== null ? (
            <option value="" disabled={required}>
              {placeholder}
            </option>
          ) : null}
          {opcoes.map((o) => (
            <option key={o.valor} value={o.valor} disabled={o.desabilitada}>
              {o.rotulo}
            </option>
          ))}
          {grupos?.map((g) => (
            <optgroup key={g.rotulo} label={g.rotulo}>
              {g.opcoes.map((o) => (
                <option key={o.valor} value={o.valor} disabled={o.desabilitada}>
                  {o.rotulo}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <span className="mz-campo-chevron">
          {travado ? <Icone nome="lock" tamanho={18} rotulo="Bloqueado" /> : <Icone nome="chevron-down" tamanho={18} />}
        </span>
      </span>
      <MensagensCampo ids={ids} ajuda={ajuda} erro={erro} bloqueado={bloqueado} />
    </div>
  );
}

interface MarcavelProps {
  name?: string;
  value?: string;
  marcada?: boolean;
  aoMudar?: (marcada: boolean) => void;
  marcadaInicial?: boolean;
  desabilitada?: boolean;
  id?: string;
  form?: string;
}

function propsMarcavel(p: MarcavelProps) {
  return {
    id: p.id,
    name: p.name,
    value: p.value,
    form: p.form,
    checked: p.aoMudar ? Boolean(p.marcada) : undefined,
    defaultChecked: p.aoMudar ? undefined : p.marcadaInicial,
    onChange: p.aoMudar ? (e: ChangeEvent<HTMLInputElement>) => p.aoMudar?.(e.target.checked) : undefined,
    disabled: p.desabilitada || undefined,
  };
}

export function CaixaMarcacao({
  rotulo,
  descricao,
  visivel = true,
  ...p
}: MarcavelProps & { rotulo: ReactNode; descricao?: ReactNode; visivel?: boolean }) {
  return (
    <label className={cx("mz-caixa-rotulo", p.desabilitada && "mz-caixa-rotulo--desab")}>
      <input type="checkbox" className="mz-vh" {...propsMarcavel(p)} />
      <span className="mz-caixa" aria-hidden="true">
        <Icone nome="check" tamanho={14} />
      </span>
      {visivel ? (
        <span className="mz-caixa-textos">
          <span>{rotulo}</span>
          {descricao ? <span className="mz-campo-ajuda">{descricao}</span> : null}
        </span>
      ) : (
        <span className="mz-vh">{rotulo}</span>
      )}
    </label>
  );
}

export function Alternador({ rotulo, descricao, ...p }: MarcavelProps & { rotulo: ReactNode; descricao?: ReactNode }) {
  return (
    <label className="mz-alternador">
      <span className="mz-caixa-textos">
        <span>{rotulo}</span>
        {descricao ? <span className="mz-campo-ajuda">{descricao}</span> : null}
      </span>
      <input type="checkbox" role="switch" className="mz-vh" {...propsMarcavel(p)} />
      <span className="mz-alternador-trilho" aria-hidden="true">
        <span className="mz-alternador-botao">
          <Icone nome="check" tamanho={12} />
        </span>
      </span>
    </label>
  );
}

export function OpcaoCartao({ rotulo, descricao, ...p }: MarcavelProps & { rotulo: ReactNode; descricao?: ReactNode }) {
  return (
    <label className="mz-opcao">
      <input type="radio" className="mz-vh" {...propsMarcavel(p)} />
      <span className="mz-radio" aria-hidden="true" />
      <span className="mz-caixa-textos">
        <span className="mz-opcao-rotulo">{rotulo}</span>
        {descricao ? <span className="mz-campo-ajuda">{descricao}</span> : null}
      </span>
    </label>
  );
}

export function GrupoOpcoes({
  legenda,
  legendaOculta,
  ajuda,
  erro,
  children,
}: {
  legenda: ReactNode;
  legendaOculta?: boolean;
  ajuda?: ReactNode;
  erro?: ReactNode;
  children: ReactNode;
}) {
  const ids = useIdsCampo();
  return (
    <fieldset className="mz-grupo-opcoes" aria-describedby={descricoes(ids, { ajuda, erro })}>
      <legend className={legendaOculta ? "mz-vh" : "mz-campo-rotulo"}>{legenda}</legend>
      {children}
      <MensagensCampo ids={ids} ajuda={ajuda} erro={erro} />
    </fieldset>
  );
}

export function Segmentado({
  rotulo,
  rotuloOculto,
  name,
  opcoes,
  valor,
  aoMudar,
  valorInicial,
  larguraTotal,
  id,
  ajuda,
  erro,
  bloqueado,
}: {
  rotulo: ReactNode;
  rotuloOculto?: boolean;
  name: string;
  opcoes: OpcaoSelecao[];
  valor?: string;
  aoMudar?: (valor: string) => void;
  valorInicial?: string;
  larguraTotal?: boolean;
  id?: string;
  ajuda?: ReactNode;
  erro?: ReactNode;
  bloqueado?: ReactNode;
}) {
  const ids = useIdsCampo(id);
  const travado = Boolean(bloqueado);
  return (
    <fieldset
      className={cx("mz-seg-campo", Boolean(erro) && "mz-campo--erro")}
      aria-describedby={descricoes(ids, { ajuda, erro, bloqueado })}
      aria-invalid={erro ? true : undefined}
    >
      <legend className={rotuloOculto ? "mz-vh" : "mz-campo-rotulo"}>{rotulo}</legend>
      <div className={cx("mz-seg", larguraTotal && "mz-seg--total")}>
        {opcoes.map((o) => (
          <label key={o.valor} className="mz-seg-item">
            <input
              type="radio"
              className="mz-vh"
              name={name}
              value={o.valor}
              checked={aoMudar ? valor === o.valor : undefined}
              defaultChecked={aoMudar ? undefined : valorInicial === o.valor}
              onChange={aoMudar ? () => aoMudar(o.valor) : undefined}
              disabled={travado || o.desabilitada || undefined}
            />
            <Icone nome="check" tamanho={16} />
            <span>{o.rotulo}</span>
          </label>
        ))}
      </div>
      <MensagensCampo ids={ids} ajuda={ajuda} erro={erro} bloqueado={bloqueado} />
    </fieldset>
  );
}

export function SeletorCor({
  name = "cor",
  valor,
  aoMudar,
  rotulo = "Cor",
}: {
  name?: string;
  valor: CorDs | "";
  aoMudar: (valor: CorDs | "") => void;
  rotulo?: string;
}) {
  const atual = CORES_DISCIPLINA.find((c) => c.cor.toLowerCase() === valor);
  return (
    <fieldset className="mz-seletor-cor">
      <legend className="mz-campo-rotulo">
        {rotulo}: {atual ? atual.rotulo : "Automática"}
      </legend>
      <div className="mz-seletor-cor-grade">
        {CORES_DISCIPLINA.map((c) => {
          const id = c.cor.toLowerCase() as CorDs;
          return (
            <label key={id} className="mz-seletor-cor-item" title={c.rotulo}>
              <input
                type="radio"
                className="mz-vh"
                name={name}
                value={c.cor}
                checked={valor === id}
                onChange={() => aoMudar(id)}
              />
              <span className={cx("mz-seletor-cor-amostra", `mz-disc-${id}`)}>
                <Icone nome="check" tamanho={16} />
              </span>
              <span className="mz-vh">{c.rotulo}</span>
            </label>
          );
        })}
      </div>
      <OpcaoCartao
        rotulo="Automática"
        descricao="Usa a cor calculada pelo código."
        name={name}
        value=""
        marcada={valor === ""}
        aoMudar={() => aoMudar("")}
      />
    </fieldset>
  );
}

export function Busca({
  rotulo,
  placeholder = "Buscar por código ou nome",
  name,
  valor,
  aoMudar,
  valorInicial,
}: {
  rotulo?: string;
  placeholder?: string;
  name?: string;
  valor?: string;
  aoMudar?: (valor: string) => void;
  valorInicial?: string;
}) {
  return (
    <div className="mz-busca" role="search">
      <Icone nome="magnifying-glass" tamanho={20} />
      <input
        className="mz-busca-campo"
        type="search"
        name={name}
        aria-label={rotulo ?? placeholder}
        placeholder={placeholder}
        value={aoMudar ? valor ?? "" : undefined}
        defaultValue={aoMudar ? undefined : valorInicial}
        onChange={aoMudar ? (e) => aoMudar(e.target.value) : undefined}
        enterKeyHint="search"
      />
      {aoMudar && valor ? (
        <button type="button" className="mz-btn-icone mz-btn-icone--pequeno" aria-label="Limpar busca" title="Limpar busca" onClick={() => aoMudar("")}>
          <Icone nome="xmark" tamanho={18} />
        </button>
      ) : null}
    </div>
  );
}
