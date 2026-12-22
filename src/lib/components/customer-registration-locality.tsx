"use client";

import type { ComponentProps } from "react";
import CustomerAddressLocality from "./customer-address-locality";

type Props = ComponentProps<typeof CustomerAddressLocality> & {
  lockState: boolean;
  lockCity: boolean;
};

/** State and city may have different permissions when only one value is missing. */
export default function CustomerRegistrationLocality({ lockState, lockCity, ...props }: Props) {
  if (lockState === lockCity) return <CustomerAddressLocality {...props} readOnly={lockState} />;
  return (
    <>
      {props.showState !== false && (
        <CustomerAddressLocality
          {...props}
          showCity={false}
          readOnly={lockState}
          onChange={next => props.onChange({ ...next, city: lockCity ? props.city : next.city })}
        />
      )}
      {props.showCity !== false && (
        <CustomerAddressLocality {...props} showState={false} readOnly={lockCity} />
      )}
    </>
  );
}
