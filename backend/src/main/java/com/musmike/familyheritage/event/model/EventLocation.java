package com.musmike.familyheritage.event.model;

import com.musmike.familyheritage.common.model.Location;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "event_locations", uniqueConstraints = {@UniqueConstraint(columnNames = {"event_id", "location_id"})})
@Getter
@Setter
@NoArgsConstructor
public class EventLocation {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne
    @JoinColumn(name = "event_id")
    private Event event;

    @ManyToOne
    @JoinColumn(name = "location_id")
    private Location location;
}
