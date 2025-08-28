import cardStyles from './card.module.scss';

export function getCardFormTemplate(): string {
	return `
      <div class="${cardStyles['cybersource-microform-container']}">
        <form id="payment-form" class="${cardStyles['payment-form']}">
          <div class="${cardStyles['form-section']}">
            <h3 class="${cardStyles['section-title']}">Payment Details</h3>
            <div class="${cardStyles['field-group']}">
              <label for="cardholderName" class="${cardStyles['field-label']}">
                Cardholder Name *
              </label>
              <input type="text" id="cardholderName" name="cardholderName" required 
                     class="${cardStyles['text-input']}"
                     placeholder="Enter cardholder name" autocomplete="cc-name">
            </div>
            <div class="${cardStyles['field-group']}">
              <label for="number-container" class="${cardStyles['field-label']}">
                Card Number *
              </label>
              <div class="${cardStyles['card-number-container']}">
                <div id="number-container" class="${cardStyles['microform-field']}"></div>
                <div id="card-brand-icon" class="${cardStyles['card-brand-icon']} ${cardStyles.hidden}"></div>
              </div>
            </div>
            <div class="${cardStyles['expiry-cvv-grid']}">
              <div class="${cardStyles['field-group']}">
                <label for="expMonth" class="${cardStyles['field-label']}">
                  Expiry Month *
                </label>
                <select id="expMonth" name="expMonth" required class="${cardStyles['select-input']}" autocomplete="cc-exp-month">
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
              <div class="${cardStyles['field-group']}">
                <label for="expYear" class="${cardStyles['field-label']}">
                  Expiry Year *
                </label>
                <select id="expYear" name="expYear" required class="${cardStyles['select-input']}" autocomplete="cc-exp-year">
                  <option value="">Year</option>
                  ${generateYearOptions()}
                </select>
              </div>
              <div class="${cardStyles['field-group']}">
                <label for="securityCode-container" id="security-code-label" class="${cardStyles['field-label']} ${cardStyles['security-code-label']}">
                  CVV *
                </label>
                <div class="${cardStyles['cvv-container']}">
                  <div id="securityCode-container" class="${cardStyles['microform-field']}"></div>
                </div>
              </div>
            </div>
          </div>
        </form>
        <div id="errors-output" class="${cardStyles['errors-output']}" role="alert"></div>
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