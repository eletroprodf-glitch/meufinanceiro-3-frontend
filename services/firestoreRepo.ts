import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "./firebase";
import type { UserData, UserSettings } from "./types";

const defaultSettings: UserSettings = {
  companyName: "Meu Negócio",
  companyLogo: "",
  email: "contato@email.com",
  phone: "(00) 00000-0000",
  address: "Sua Rua, 123",
  cnpj: "00.000.000/0001-00",
  pricePerKm: 3.5,
  baseServiceFee: 150,
  monthlyGoal: 10000,
  pdfValidityDays: 15,
  pdfPaymentTerms: "50% de entrada e 50% na conclusão.",
  pdfExecutionTerms: "A combinar após aprovação.",
  pdfReceiptText:
    "Recebemos de {CLIENTE_NOME}, portador(a) do CPF/CNPJ nº {CLIENTE_CPF}, a importância de R$ {VALOR_PAGO}, referente ao pagamento parcial/total dos serviços prestados conforme orçamento nº {ORCAMENTO_ID}.",
  pdfContractClause1:
    "O presente contrato tem por objeto a prestação de serviços discriminada no orçamento nº {ORCAMENTO_ID}, que passa a ser parte integrante deste instrumento, detalhando os seguintes itens: {LISTA_ITENS}.",
  pdfContractClause2:
    "A CONTRATADA se compromete a executar os serviços com a devida diligência e técnica, utilizando materiais de boa qualidade, respeitando os prazos acordados e fornecendo toda a mão de obra necessária para a completa execução do objeto.",
  pdfContractClause3:
    "O CONTRATANTE se obriga a efetuar o pagamento do valor acordado na forma e prazo estipulados, fornecer todas as informações necessárias para a execução dos serviços e garantir o acesso da equipe da CONTRATADA ao local de execução, quando aplicável.",
  pdfContractClause4:
    "Pela prestação dos serviços, o CONTRATANTE pagará à CONTRATADA o valor total de R$ {VALOR_TOTAL}. O pagamento será realizado conforme as condições estabelecidas no orçamento (proposta).",
  pdfContractClause5:
    "O prazo para a execução dos serviços será estipulado em comum acordo entre as partes após a aprovação desta proposta e a confirmação do pagamento inicial. O presente contrato vigerá da data de sua assinatura até a conclusão e quitação total dos serviços.",
  pdfContractClause6:
    "O contrato poderá ser rescindido por qualquer das partes mediante comunicação por escrito com 15 dias de antecedência. Em caso de rescisão por parte do CONTRATANTE, serão devidos os valores correspondentes aos serviços já executados até a data da notificação.",
  pdfContractClause7:
    "Para dirimir quaisquer controvérsias oriundas do CONTRATO, as partes elegem o foro da comarca de {FORO_CIDADE}.",
};

export const getInitialUserData = (): UserData => ({
  transactions: [],
  budgets: [],
  loans: [],
  contacts: [],
  activities: [],
  settings: defaultSettings,
});

export async function loadUserData(uid: string): Promise<UserData> {
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);

  if (!snap.exists()) {
    const initial = getInitialUserData();
    await setDoc(
      ref,
      { ...initial, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
      { merge: true }
    );
    return initial;
  }

  const data = snap.data() as Partial<UserData>;
  // garante defaults
  return {
    ...getInitialUserData(),
    ...data,
    settings: { ...defaultSettings, ...(data.settings || {}) },
  };
}

export async function saveUserData(uid: string, userData: UserData): Promise<void> {
  const ref = doc(db, "users", uid);
  await setDoc(ref, { ...userData, updatedAt: serverTimestamp() }, { merge: true });
}
