package com.example.qarin.repo;

import com.example.qarin.domain.PricingIntent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface PricingIntentRepository extends JpaRepository<PricingIntent, Long> {
    Optional<PricingIntent> findByRfqIdAndInsurerId(Long rfqId, Long insurerId);
}
