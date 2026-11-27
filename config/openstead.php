<?php

return [
    'managed' => (bool) env('OPENSTEAD_MANAGED', false),
    'api' => env('OPENSTEAD_API_URL'),
    'origin' => env('OPENSTEAD_ORIGIN'),
];
