export function getCardFormTemplate(): string {
	return `
      <div class="cybersource-microform-container">
        <form id="payment-form" class="payment-form">
          <div class="form-section">
            <h3 class="section-title">Payment Details</h3>
            <div class="field-group">
              <label for="cardholderName" class="field-label">
                Cardholder Name *
              </label>
              <input type="text" id="cardholderName" name="cardholderName" required 
                     class="text-input"
                     placeholder="Enter cardholder name" autocomplete="cc-name">
            </div>
            <div class="field-group">
              <label for="number-container" class="field-label">
                Card Number *
              </label>
              <div class="card-number-container">
                <div id="number-container" class="microform-field"></div>
                <div id="card-brand-icon" class="card-brand-icon hidden"></div>
              </div>
            </div>
            <div class="expiry-cvv-grid">
              <div class="field-group">
                <label for="expMonth" class="field-label">
                  Expiry Month *
                </label>
                <select id="expMonth" name="expMonth" required class="select-input" autocomplete="cc-exp-month">
                  <option value="">Month</option>
                  <option value="01">01</option>
                  <option value="02">02</option>
                  <option value="03">03</option>
                  <option value="04">04</option>
                  <option value="05">05</option>
                  <option value="06">06</option>
                  <option value="07">07</option>
                  <option value="08">08</option>
                  <option value="09">09</option>
                  <option value="10">10</option>
                  <option value="11">11</option>
                  <option value="12">12</option>
                </select>
              </div>
              <div class="field-group">
                <label for="expYear" class="field-label">
                  Expiry Year *
                </label>
                <select id="expYear" name="expYear" required class="select-input" autocomplete="cc-exp-year">
                  <option value="">Year</option>
                  ${generateYearOptions()}
                </select>
              </div>
              <div class="field-group">
                <label for="securityCode-container" id="security-code-label" class="field-label security-code-label">
                  CVV *
                </label>
                <div class="cvv-container">
                  <div id="securityCode-container" class="microform-field"></div>
                </div>
              </div>
            </div>
          </div>
        </form>
        <div id="errors-output" class="errors-output" role="alert"></div>
        <input type="hidden" id="flexresponse" name="flexresponse">
      </div>
    `;
}

function generateYearOptions(): string {
	const currentYear = new Date().getFullYear();
	const yearOptions: string[] = [];
	
	for (let i = 0; i < 10; i++) {
		const year = currentYear + i;
		yearOptions.push(`<option value="${year}">${year}</option>`);
	}
	
	return yearOptions.join("\n                  ");
}