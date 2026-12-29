document.addEventListener('DOMContentLoaded', () => {
  const cardProducts = document.querySelectorAll(".product-card-wrapper");
  if (!cardProducts.length) return;

  // Helper: Detect currency format from a text string containing a price (e.g. "$25.00", "25,00 €", "Rs. 1,500")
  function getCurrencyFormat(priceStr) {
    priceStr = priceStr.trim();
    const firstDigitIndex = priceStr.search(/\d/);
    const lastDigitIndex = priceStr.length - 1 - priceStr.split('').reverse().join('').search(/\d/);
    
    if (firstDigitIndex === -1) return null;
    
    const prefix = priceStr.substring(0, firstDigitIndex);
    const suffix = priceStr.substring(lastDigitIndex + 1);
    const numberPart = priceStr.substring(firstDigitIndex, lastDigitIndex + 1);
    
    let decimal = '';
    let thousand = '';
    
    const hasDecimals = numberPart.match(/([.,])\d{2}$/);
    if (hasDecimals) {
      decimal = hasDecimals[1];
      thousand = decimal === '.' ? ',' : '.';
      if (decimal === '.' && !numberPart.includes(',')) {
        thousand = numberPart.includes(' ') ? ' ' : '';
      } else if (decimal === ',' && !numberPart.includes('.')) {
        thousand = numberPart.includes(' ') ? ' ' : '';
      }
    } else {
      thousand = numberPart.includes(',') ? ',' : (numberPart.includes('.') ? '.' : (numberPart.includes(' ') ? ' ' : ''));
    }
    
    return {
      prefix,
      suffix,
      decimal,
      thousand,
      hasDecimals: !!hasDecimals
    };
  }

  // Helper: Format a cents price using the detected format
  function formatMoney(cents, format) {
    if (!format) return (cents / 100).toFixed(2);
    
    let value;
    if (format.hasDecimals) {
      value = (cents / 100).toFixed(2);
    } else {
      value = Math.round(cents / 100).toString();
    }
    
    let parts = value.split('.');
    let dollars = parts[0];
    let centsPart = parts[1];
    
    if (format.thousand) {
      const regex = /(\d)(?=(\d{3})+(?!\d))/g;
      dollars = dollars.replace(regex, '$1' + format.thousand);
    }
    
    let formattedNumber = dollars;
    if (format.hasDecimals && centsPart !== undefined) {
      formattedNumber += format.decimal + centsPart;
    }
    
    return format.prefix + formattedNumber + format.suffix;
  }

  cardProducts.forEach(cardProduct => {
    const optionContainers = cardProduct.querySelectorAll(".card_product-option");
    if (!optionContainers.length) return;

    const productImg = cardProduct.querySelector(".card__media .motion-reduce");
    const cardProductUrls = cardProduct.querySelectorAll(".full-unstyled-link");
    const variantIdInput = cardProduct.querySelector("input[name='id'].product-variant-id");
    const priceContainer = cardProduct.querySelector(".price");
    
    // Quick Add submit button and its text container
    const submitButton = cardProduct.querySelector("button[type='submit'][name='add']");
    const submitButtonText = submitButton ? (submitButton.querySelector(".quick-add_choose") || submitButton.querySelector("span:not(.icon-wrap)")) : null;

    // Detect currency format once per card from its current price element
    let detectedFormat = null;
    if (priceContainer) {
      const priceItem = priceContainer.querySelector(".price-item");
      if (priceItem) {
        detectedFormat = getCurrencyFormat(priceItem.textContent);
      }
    }

    optionContainers.forEach(container => {
      container.addEventListener("change", (event) => {
        const selectedRadio = event.target;
        if (!selectedRadio || !selectedRadio.dataset.optionVariant) return;

        const variant = JSON.parse(selectedRadio.dataset.optionVariant);
        
        // 1. Update text label showing selected option value
        const selectedValueLabel = container.querySelector(".selected-value");
        if (selectedValueLabel) {
          selectedValueLabel.textContent = selectedRadio.value;
        }

        // 2. Update Image
        if (productImg && variant?.featured_image) {
          productImg.src = variant.featured_image.src + "&width=533";
          productImg.srcset = `
            ${variant.featured_image.src}&width=165 165w,
            ${variant.featured_image.src}&width=360 360w,
            ${variant.featured_image.src}&width=533 533w,
            ${variant.featured_image.src}&width=720 720w,
            ${variant.featured_image.src}&width=940 940w,
            ${variant.featured_image.src}&width=1066 1066w
          `;
        }

        // 3. Update all links with correct variant query param
        if (cardProductUrls.length && variant.id) {
          cardProductUrls.forEach(cardProductUrl => {
            try {
              const url = new URL(cardProductUrl.href, window.location.origin);
              url.searchParams.set("variant", variant.id);
              cardProductUrl.href = url.pathname + url.search;
            } catch (e) {
              const baseHref = cardProductUrl.href.split('?')[0];
              cardProductUrl.href = baseHref + "?variant=" + variant.id;
            }
          });
        }

        // 4. Update the hidden form input for adding to cart
        if (variantIdInput) {
          variantIdInput.value = variant.id;
          if (variant.available) {
            variantIdInput.removeAttribute('disabled');
          } else {
            variantIdInput.setAttribute('disabled', 'disabled');
          }
        }

        // 5. Update Quick Add/Choose Button Availability
        if (submitButton) {
          if (variant.available) {
            submitButton.removeAttribute('disabled');
            if (submitButtonText) submitButtonText.textContent = "Choose";
            submitButton.querySelector(".sold-out-message")?.classList.add("hidden");
          } else {
            submitButton.setAttribute('disabled', 'disabled');
            if (submitButtonText) submitButtonText.textContent = "Sold Out";
            submitButton.querySelector(".sold-out-message")?.classList.remove("hidden");
          }
        }

        // 6. Update Price displayed in the DOM
        if (priceContainer && detectedFormat) {
          const isSale = variant.compare_at_price > variant.price;
          
          // Toggle price classes
          if (isSale) {
            priceContainer.classList.add("price--on-sale");
          } else {
            priceContainer.classList.remove("price--on-sale");
          }

          if (variant.available) {
            priceContainer.classList.remove("price--sold-out");
          } else {
            priceContainer.classList.add("price--sold-out");
          }

          // Format prices
          const formattedPrice = formatMoney(variant.price, detectedFormat);
          const formattedComparePrice = variant.compare_at_price ? formatMoney(variant.compare_at_price, detectedFormat) : '';

          // Update elements for regular price view
          const regularPriceItem = priceContainer.querySelector(".price__regular .price-item--regular");
          if (regularPriceItem) {
            regularPriceItem.textContent = formattedPrice;
          }

          // Update elements for sale price view
          const saleComparePriceItem = priceContainer.querySelector(".price__sale .price-item--regular");
          if (saleComparePriceItem) {
            if (formattedComparePrice) {
              saleComparePriceItem.textContent = formattedComparePrice;
              // Make sure any parent layout container is visible
              saleComparePriceItem.closest('span')?.removeAttribute('hidden');
            } else {
              saleComparePriceItem.closest('span')?.setAttribute('hidden', 'true');
            }
          }
          const salePriceItem = priceContainer.querySelector(".price__sale .price-item--sale");
          if (salePriceItem) {
            salePriceItem.textContent = formattedPrice;
          }
        }
      });
    });
  });
});