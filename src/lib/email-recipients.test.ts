import { describe, expect, it } from "vitest";
import {
  customerAddresses,
  recipientVariables,
  saveDestinations,
  validRecipientEmail,
  type EmailCustomerDetail,
} from "./email-recipients";

function example(): EmailCustomerDetail {
  return {
    customer: {
      CODIGO: 42,
      RAZAO: "Solar Móveis",
      FANTASIA: "Solar",
      COD_ERP: "0083",
      EMAIL: " contato@solar.example ",
      EMAIL2: "vendas@solar.example",
      CONTATO_MAIL: "Marina",
    },
    contacts: [
      { CODIGO: "7", CLIENTE: 42, NOME: "Bento", EMAIL: "bento@solar.example" },
      { CODIGO: "8", CLIENTE: 52, NOME: "Outro cliente", EMAIL: "outro@loja.example" },
    ],
    registrationAccess: { admin: false, mode: "NULOS", editContacts: true, deleteContacts: false },
  };
}

describe("Destinatários de modelos de e-mail", () => {
  it("separa endereço principal, alternativo e contatos da ficha selecionada", () => {
    const choices = customerAddresses(example());
    expect(choices.map((choice) => [choice.email, choice.origin])).toEqual([
      ["contato@solar.example", "E-mail principal"],
      ["vendas@solar.example", "E-mail alternativo"],
      ["bento@solar.example", "Contato"],
    ]);
    expect(choices[0].variables.CONTATO_MAIL).toBe("Marina");
    expect(choices[2].variables).toEqual({
      RAZAO_SOCIAL: "Solar Móveis",
      CODIGO_CLI: "42",
      CODIGO_ERP: "0083",
      CONTATO_MAIL: "Bento",
    });
  });

  it("mantém opções distintas de saudação no mesmo endereço e descarta duplicatas idênticas", () => {
    const detail = example();
    detail.customer.EMAIL2 = "CONTATO@solar.example; inválido";
    detail.contacts[0].EMAIL = "contato@solar.example";
    const choices = customerAddresses(detail);
    expect(choices.map((choice) => choice.variables.CONTATO_MAIL)).toEqual(["Marina", "Bento"]);
    expect(choices[0].key).not.toBe(choices[1].key);
    detail.customer.CODIGO = -1;
    expect(customerAddresses(detail)).toEqual([]);
  });

  it("aceita um e-mail avulso sem aproveitar o contato de um destinatário anterior", () => {
    expect(validRecipientEmail("marina@solar.example")).toBe(true);
    expect(validRecipientEmail("a@a.com,b@b.com")).toBe(false);
    expect(validRecipientEmail("contato")).toBe(false);
    expect(recipientVariables(example().customer)).not.toHaveProperty("CONTATO_MAIL");
    expect(recipientVariables(undefined, " Ana ")).toEqual({ CONTATO_MAIL: "Ana" });
    expect(recipientVariables(undefined)).toEqual({});
  });

  it("permite apenas campos vazios e respeita o acesso separado à criação de contato", () => {
    const detail = example();
    expect(saveDestinations(detail)).toEqual(["CONTACT"]);
    detail.customer.EMAIL2 = " ";
    expect(saveDestinations(detail)).toEqual(["EMAIL2", "CONTACT"]);
    detail.registrationAccess = {
      admin: true,
      mode: "TOTAL",
      editContacts: false,
      deleteContacts: false,
    };
    expect(saveDestinations(detail)).toEqual(["EMAIL2"]);
    detail.customer.EMAIL = null;
    expect(saveDestinations(detail)).toEqual(["EMAIL", "EMAIL2"]);
    detail.registrationAccess = null;
    expect(saveDestinations(detail)).toEqual([]);
  });
});
