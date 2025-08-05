export function getCardFormTemplate(): string {
	return `
      <div class="cybersource-microform-container">
        <form id="payment-form" class="space-y-4">
          <div class="space-y-4">
            <h3 class="text-lg font-semibold text-gray-800">Payment Details</h3>
            <div>
              <label for="cardholderName" class="block text-sm font-medium text-gray-700 mb-1">
                Cardholder Name *
              </label>
              <input type="text" id="cardholderName" name="cardholderName" required 
                     class="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                     placeholder="Enter cardholder name" autocomplete="cc-name">
            </div>
            <div>
              <label for="number-container" class="block text-sm font-medium text-gray-700 mb-1">
                Card Number *
              </label>
              <div class="relative">
                <div id="number-container" class="border border-gray-300 rounded-md px-3 py-2 min-h-[2.5rem] focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500"></div>
                <div id="card-brand-icon" class="card-brand-icon hidden"></div>
              </div>
            </div>
            <div class="grid grid-cols-3 gap-4">
              <div>
                <label for="expMonth" class="block text-sm font-medium text-gray-700 mb-1">
                  Expiry Month *
                </label>
                <select id="expMonth" name="expMonth" required class="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500" autocomplete="cc-exp-month">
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
              <div>
                <label for="expYear" class="block text-sm font-medium text-gray-700 mb-1">
                  Expiry Year *
                </label>
                <select id="expYear" name="expYear" required class="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500" autocomplete="cc-exp-year">
                  <option value="">Year</option>
                  ${generateYearOptions()}
                </select>
              </div>
              <div>
                <label for="securityCode-container" id="security-code-label" class="block text-sm font-medium text-gray-700 mb-1 security-code-label">
                  CVV *
                </label>
                <div id="securityCode-container" class="border border-gray-300 rounded-md px-3 py-2 min-h-[2.5rem] focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500"></div>
              </div>
            </div>
          </div>
        </form>
        <div id="errors-output" class="text-red-600 mt-2 text-sm" role="alert"></div>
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