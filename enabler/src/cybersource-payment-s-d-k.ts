
/**
 * Represents a CybersourcePaymentSDK SDK.
 */
export class CybersourcePaymentSDK {
  private environment: string;

  /**
   * Creates an instance of CybersourcePaymentSDK.
   * @param environment - The environment for the SDK.
   */
  constructor({ environment }) {
    this.environment = environment;
    console.log('CybersourcePaymentSDK constructor', this.environment);
  }

  /**
   * Initializes the SDK with the specified options.
   * @param opts - The options for initializing the SDK.
   */
  init(opts: any) {
    console.log('CybersourcePaymentSDK init', opts);
  }
}
