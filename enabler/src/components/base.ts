import { CybersourcePaymentSDK } from '../cybersource-payment-s-d-k.ts';
import { ComponentOptions, PaymentComponent, PaymentMethod, PaymentResult } from '../payment-enabler/payment-enabler';
import { BaseOptions } from "../payment-enabler/cybersource-payment-enabler.ts";

export type ElementOptions = {
  paymentMethod: PaymentMethod;
};



/**
 * Base Web Component
 */
export abstract class BaseComponent implements PaymentComponent {
  protected paymentMethod: ElementOptions['paymentMethod'];
  protected sdk: CybersourcePaymentSDK;
  protected processorUrl: BaseOptions['processorUrl'];
  protected sessionId: BaseOptions['sessionId'];
  protected environment: BaseOptions['environment'];
  protected onComplete: (result: PaymentResult) => void;
  protected onError: (error?: any) => void;

  constructor(paymentMethod: PaymentMethod, baseOptions: BaseOptions, _componentOptions: ComponentOptions) {
    this.paymentMethod = paymentMethod;
    this.sdk = baseOptions.sdk;
    this.processorUrl = baseOptions.processorUrl;
    this.sessionId = baseOptions.sessionId;
    this.environment = baseOptions.environment;
    this.onComplete = baseOptions.onComplete;
    this.onError = baseOptions.onError;
  }

  abstract submit(): void;
  
  init= () => {
    const clientLibrary = "https://testflex.cybersource.com/microform/bundle/v2.6.0/flex-microform.min.js";
    const clientLibraryIntegrity = "sha256-4kqrcJLLnDbKM+NaonaxUg8RWp8NmtnjQo7PJcWrLzg=";
    // create script tag
    const script = document.createElement("script");
    script.src = clientLibrary;
    script.type = "text/javascript";
    script.async = true;
    script.integrity = clientLibraryIntegrity;
    script.crossOrigin = "anonymous";
    // run setup code after script has loaded successfully
    script.onload = function () {
      // SETUP
      
    };
    // insert to document
    document.getElementById(this.mountElement).appendChild(script);
  }
  private  mountElement: string = ''
  mount = (selector: string) => {
    console.log('mounting component');
    this.mountElement = selector;
    const element: HTMLElement = document.querySelector(selector)
    if (!element) {
      throw new Error(`Element ${selector} not found`);
    }
    element.insertAdjacentHTML("afterbegin", this._getTemplate());
    this.init();

  }

  showValidation?(): void;
  isValid?(): boolean;
  getState?(): {
    card?: {
      endDigits?: string;
      brand?: string;
      expiryDate? : string;
    }
  };
  isAvailable?(): Promise<boolean>;

  private _getTemplate = (): string => {
    console.log('getting template');
    const template = 
      `<h1></h1>
        <div id="errors-output" role="alert"></div>
        <form action="/token" id="my-sample-form" method="post">
          <div class="form-group">
            <label id="routingNumber-label">Routing Number</label>
            <div id="routingNumber-container" class="form-control"></div>
            <label for="accountNumber-label">Account Number</label>
            <div id="accountNumber-container" class="form-control"></div>
            <label for="accountNumberConfirm-label">Account Number Confirm</label>
            <div id="accountNumberConfirm-container" class="form-control"></div>
          </div>

          <div class="form-row">
            <div class="form-group col-md-6">
            <label for="accountType">Account Type</label>
            <select id="accountType" name="accountType" class="form-control">
                <option value="C">Checking</option>
                <option value="S">Savings</option>
                <option value="X">Corporate checking</option>
            </select>
        </div>
    </div>

    <button type="button" id="pay-button" class="btn btn-primary">Pay</button>
    <input type="hidden" id="flexresponse" name="flexresponse"></form>`
    return template;
  }
}