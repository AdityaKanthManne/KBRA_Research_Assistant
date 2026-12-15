import argparse
import json

from data.demo.generate import loans, prices
from quant_engine.models import credit_train, forecast, simulate

p = argparse.ArgumentParser(description="Framework-independent research engine")
p.add_argument("model", choices=["credit", "forecast", "simulation"])
a = p.parse_args()
result = (
    credit_train(loans())
    if a.model == "credit"
    else forecast(prices())
    if a.model == "forecast"
    else simulate()
)
print(json.dumps(result, indent=2))
