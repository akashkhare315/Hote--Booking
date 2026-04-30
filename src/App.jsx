import React, { useState, useCallback } from "react";

const TOTAL_FLOORS = 10;

// Helper to get number of rooms per floor
const getRoomsOnFloor = (floor) => (floor === 10 ? 7 : 10);

// Helper to generate room ID
const getRoomId = (floor, pos) => {
  return floor === 10 ? 1000 + pos : floor * 100 + pos;
};

// Initialize hotel state
const initializeRooms = () => {
  const initialRooms = {};
  for (let f = 1; f <= TOTAL_FLOORS; f++) {
    const totalRooms = getRoomsOnFloor(f);
    for (let p = 1; p <= totalRooms; p++) {
      const id = getRoomId(f, p);
      initialRooms[id] = { id, floor: f, pos: p, status: "available" };
    }
  }
  return initialRooms;
};

// Calculate travel time between two rooms based on assignment rules
const calculateTravelTime = (room1, room2) => {
  if (room1.floor === room2.floor) {
    // 1 minute per room horizontally
    return Math.abs(room1.pos - room2.pos);
  }
  // Vertical travel: 2 mins per floor + walking to/from stairs (pos 1 is closest)
  const walkingToStairs = room1.pos - 1;
  const verticalTravel = Math.abs(room1.floor - room2.floor) * 2;
  const walkingFromStairs = room2.pos - 1;
  return walkingToStairs + verticalTravel + walkingFromStairs;
};

// Calculate total travel time for a group of rooms visited sequentially
const getGroupTravelTime = (rooms) => {
  if (rooms.length <= 1) return 0;
  
  // Sort rooms to minimize backtracking
  const sortedRooms = [...rooms].sort((a, b) => a.floor - b.floor || a.pos - b.pos);
  
  let totalTime = 0;
  for (let i = 0; i < sortedRooms.length - 1; i++) {
    totalTime += calculateTravelTime(sortedRooms[i], sortedRooms[i + 1]);
  }
  return totalTime;
};

const findOptimalRooms = (rooms, requiredCount) => {
  const availableRooms = Object.values(rooms).filter((r) => r.status === "available");
  
  if (availableRooms.length < requiredCount) {
    return null; // Not enough rooms available
  }

  // Group rooms by floor to check single-floor combinations first
  const roomsByFloor = {};
  availableRooms.forEach((room) => {
    if (!roomsByFloor[room.floor]) roomsByFloor[room.floor] = [];
    roomsByFloor[room.floor].push(room);
  });

  let bestCombo = null;
  let minTravelTime = Infinity;

  // 1. Check all possible contiguous combinations on the same floor
  Object.values(roomsByFloor).forEach((floorRooms) => {
    floorRooms.sort((a, b) => a.pos - b.pos);
    if (floorRooms.length >= requiredCount) {
      for (let i = 0; i <= floorRooms.length - requiredCount; i++) {
        const combo = floorRooms.slice(i, i + requiredCount);
        const time = getGroupTravelTime(combo);
        if (time < minTravelTime) {
          minTravelTime = time;
          bestCombo = combo;
        }
      }
    }
  });

  // 2. Check multi-floor combinations
  // We explore combinations recursively but prune paths that exceed our best known time
  const sortedAvailable = [...availableRooms].sort((a, b) => a.floor - b.floor || a.pos - b.pos);
  
  // Quick heuristic to get a starting bound if single-floor didn't find anything
  if (!bestCombo) {
    for (let i = 0; i <= sortedAvailable.length - requiredCount; i++) {
      const combo = sortedAvailable.slice(i, i + requiredCount);
      const time = getGroupTravelTime(combo);
      if (time < minTravelTime) {
        minTravelTime = time;
        bestCombo = combo;
      }
    }
  }

  const findCombinations = (startIndex, currentSelection, currentTime) => {
    if (currentSelection.length === requiredCount) {
      if (currentTime < minTravelTime) {
        minTravelTime = currentTime;
        bestCombo = [...currentSelection];
      }
      return;
    }

    if (startIndex >= sortedAvailable.length) return;
    
    // Stop exploring this path if it's already worse than the best we've found
    if (currentTime >= minTravelTime) return;

    // Stop if we don't have enough rooms left to complete the selection
    const remainingNeeded = requiredCount - currentSelection.length;
    if (sortedAvailable.length - startIndex < remainingNeeded) return;

    const nextRoom = sortedAvailable[startIndex];
    
    // Time added by including this room
    let addedTime = 0;
    if (currentSelection.length > 0) {
      const lastRoom = currentSelection[currentSelection.length - 1];
      addedTime = calculateTravelTime(lastRoom, nextRoom);
    }

    // Include the room
    currentSelection.push(nextRoom);
    findCombinations(startIndex + 1, currentSelection, currentTime + addedTime);
    currentSelection.pop();

    // Skip the room
    findCombinations(startIndex + 1, currentSelection, currentTime);
  };

  findCombinations(0, [], 0);

  return bestCombo;
};

export default function HotelReservation() {
  const [rooms, setRooms] = useState(initializeRooms());
  const [roomCount, setRoomCount] = useState(1);
  const [lastBooking, setLastBooking] = useState(null);
  const [notification, setNotification] = useState(null);

  const showNotification = (message, isError = false) => {
    setNotification({ message, isError });
    setTimeout(() => setNotification(null), 4000);
  };

  const handleBookRooms = useCallback(() => {
    if (roomCount < 1 || roomCount > 5) {
      showNotification("Please enter a valid number of rooms (1-5).", true);
      return;
    }

    const optimalRooms = findOptimalRooms(rooms, roomCount);

    if (!optimalRooms) {
      showNotification("Not enough available rooms to fulfill your request.", true);
      return;
    }

    const roomIds = optimalRooms.map((r) => r.id);
    const travelTime = getGroupTravelTime(optimalRooms);

    setRooms((currentRooms) => {
      const updatedRooms = { ...currentRooms };
      
      // Move previously selected rooms to occupied state
      Object.keys(updatedRooms).forEach((id) => {
        if (updatedRooms[id].status === "selected") {
          updatedRooms[id] = { ...updatedRooms[id], status: "occupied" };
        }
      });
      
      // Mark new rooms as selected
      roomIds.forEach((id) => {
        updatedRooms[id] = { ...updatedRooms[id], status: "selected" };
      });
      
      return updatedRooms;
    });

    setLastBooking({ ids: roomIds, travelTime });
    showNotification(`Successfully booked rooms: ${roomIds.join(", ")}`);
  }, [rooms, roomCount]);

  const handleRandomize = () => {
    setRooms((currentRooms) => {
      const updated = { ...currentRooms };
      Object.keys(updated).forEach((id) => {
        if (updated[id].status !== "selected") {
          // Randomly occupy ~30% of available rooms
          updated[id] = {
            ...updated[id],
            status: Math.random() < 0.3 ? "occupied" : "available",
          };
        }
      });
      return updated;
    });
    showNotification("Random occupancy generated.");
    setLastBooking(null);
  };

  const handleReset = () => {
    setRooms(initializeRooms());
    setLastBooking(null);
    setNotification(null);
  };

  // Calculate statistics for the dashboard
  const stats = {
    available: 0,
    occupied: 0,
    selected: 0,
  };
  
  Object.values(rooms).forEach((room) => {
    stats[room.status]++;
  });

  return (
    <div style={styles.container}>
      <div style={styles.content}>
        <header style={styles.header}>
          <h1 style={styles.title}>Hotel Room Reservation</h1>
          <p style={styles.subtitle}>
            Optimized booking system to minimize travel time across 97 rooms.
          </p>
        </header>

        {notification && (
          <div style={{...styles.alert, backgroundColor: notification.isError ? '#fee2e2' : '#dcfce7', color: notification.isError ? '#991b1b' : '#166534'}}>
            {notification.message}
          </div>
        )}

        <div style={styles.controls}>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Number of Rooms:</label>
            <input
              type="number"
              min={1}
              max={5}
              value={roomCount}
              onChange={(e) => setRoomCount(parseInt(e.target.value) || 1)}
              style={styles.input}
            />
          </div>
          
          <button onClick={handleBookRooms} style={styles.primaryButton}>
            Book Rooms
          </button>
          <button onClick={handleRandomize} style={styles.secondaryButton}>
            Randomize Occupancy
          </button>
          <button onClick={handleReset} style={styles.dangerButton}>
            Reset All
          </button>
        </div>

        <div style={styles.dashboard}>
          <div style={styles.statBox}>
            <span style={styles.statLabel}>Available</span>
            <span style={{...styles.statValue, color: '#16a34a'}}>{stats.available}</span>
          </div>
          <div style={styles.statBox}>
            <span style={styles.statLabel}>Occupied</span>
            <span style={{...styles.statValue, color: '#dc2626'}}>{stats.occupied}</span>
          </div>
          <div style={styles.statBox}>
            <span style={styles.statLabel}>Just Booked</span>
            <span style={{...styles.statValue, color: '#2563eb'}}>{stats.selected}</span>
          </div>
        </div>

        <div style={styles.hotelGrid}>
          <div style={styles.legend}>
            <div style={styles.legendItem}>
              <div style={{...styles.legendColor, backgroundColor: '#f3f4f6', border: '1px solid #d1d5db'}} />
              <span>Available</span>
            </div>
            <div style={styles.legendItem}>
              <div style={{...styles.legendColor, backgroundColor: '#fee2e2', border: '1px solid #fca5a5'}} />
              <span>Occupied</span>
            </div>
            <div style={styles.legendItem}>
              <div style={{...styles.legendColor, backgroundColor: '#dbeafe', border: '1px solid #93c5fd'}} />
              <span>Just Booked</span>
            </div>
          </div>

          <div style={styles.building}>
            <div style={styles.stairsIndicator}>
              Stairs / Lift Area (Left Side)
            </div>
            
            {Array.from({ length: TOTAL_FLOORS }, (_, i) => TOTAL_FLOORS - i).map((floor) => {
              const floorRooms = Array.from(
                { length: getRoomsOnFloor(floor) },
                (_, p) => rooms[getRoomId(floor, p + 1)]
              );

              return (
                <div key={floor} style={styles.floorRow}>
                  <div style={styles.floorLabel}>Fl {floor}</div>
                  <div style={styles.roomsContainer}>
                    {floorRooms.map((room) => {
                      let bgColor = '#f3f4f6';
                      let borderColor = '#d1d5db';
                      let textColor = '#374151';

                      if (room.status === 'occupied') {
                        bgColor = '#fee2e2';
                        borderColor = '#fca5a5';
                        textColor = '#991b1b';
                      } else if (room.status === 'selected') {
                        bgColor = '#dbeafe';
                        borderColor = '#93c5fd';
                        textColor = '#1e3a8a';
                      }

                      return (
                        <div
                          key={room.id}
                          style={{
                            ...styles.roomCell,
                            backgroundColor: bgColor,
                            borderColor: borderColor,
                            color: textColor,
                            fontWeight: room.status === 'selected' ? 'bold' : 'normal'
                          }}
                          title={`Room ${room.id} (Floor ${room.floor}, Pos ${room.pos})`}
                        >
                          {room.id}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {lastBooking && (
          <div style={styles.bookingSummary}>
            <h3 style={styles.summaryTitle}>Booking Summary</h3>
            <p style={{ margin: '0 0 8px 0' }}><strong>Selected Rooms:</strong> {lastBooking.ids.join(', ')}</p>
            <p style={{ margin: 0 }}><strong>Total Travel Time:</strong> {lastBooking.travelTime} minutes</p>
          </div>
        )}
      </div>
    </div>
  );
}

const styles = {
  container: {
    minHeight: '100vh',
    backgroundColor: '#f9fafb',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    color: '#1f2937',
    padding: '40px 20px',
  },
  content: {
    maxWidth: '900px',
    margin: '0 auto',
  },
  header: {
    marginBottom: '30px',
  },
  title: {
    fontSize: '28px',
    fontWeight: 'bold',
    margin: '0 0 8px 0',
    color: '#111827',
  },
  subtitle: {
    fontSize: '15px',
    color: '#4b5563',
    margin: 0,
  },
  alert: {
    padding: '12px 16px',
    borderRadius: '6px',
    marginBottom: '20px',
    fontSize: '14px',
    fontWeight: '500',
  },
  controls: {
    display: 'flex',
    gap: '12px',
    alignItems: 'flex-end',
    flexWrap: 'wrap',
    marginBottom: '24px',
    backgroundColor: '#ffffff',
    padding: '20px',
    borderRadius: '8px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
  },
  inputGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  label: {
    fontSize: '13px',
    fontWeight: '600',
    color: '#4b5563',
  },
  input: {
    padding: '8px 12px',
    border: '1px solid #d1d5db',
    borderRadius: '6px',
    width: '120px',
    fontSize: '15px',
  },
  primaryButton: {
    padding: '9px 16px',
    backgroundColor: '#2563eb',
    color: 'white',
    border: 'none',
    borderRadius: '6px',
    fontSize: '14px',
    fontWeight: '500',
    cursor: 'pointer',
  },
  secondaryButton: {
    padding: '9px 16px',
    backgroundColor: '#f3f4f6',
    color: '#374151',
    border: '1px solid #d1d5db',
    borderRadius: '6px',
    fontSize: '14px',
    fontWeight: '500',
    cursor: 'pointer',
  },
  dangerButton: {
    padding: '9px 16px',
    backgroundColor: '#fee2e2',
    color: '#dc2626',
    border: '1px solid #fca5a5',
    borderRadius: '6px',
    fontSize: '14px',
    fontWeight: '500',
    cursor: 'pointer',
    marginLeft: 'auto',
  },
  dashboard: {
    display: 'flex',
    gap: '16px',
    marginBottom: '24px',
  },
  statBox: {
    backgroundColor: '#ffffff',
    padding: '12px 20px',
    borderRadius: '8px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
    display: 'flex',
    flexDirection: 'column',
    minWidth: '100px',
  },
  statLabel: {
    fontSize: '12px',
    color: '#6b7280',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  },
  statValue: {
    fontSize: '24px',
    fontWeight: 'bold',
    marginTop: '4px',
  },
  hotelGrid: {
    backgroundColor: '#ffffff',
    padding: '24px',
    borderRadius: '8px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
    marginBottom: '24px',
  },
  legend: {
    display: 'flex',
    gap: '20px',
    marginBottom: '20px',
    fontSize: '13px',
    color: '#4b5563',
  },
  legendItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
  },
  legendColor: {
    width: '16px',
    height: '16px',
    borderRadius: '4px',
  },
  building: {
    borderLeft: '4px solid #9ca3af',
    paddingLeft: '16px',
    position: 'relative',
    marginTop: '20px',
  },
  stairsIndicator: {
    position: 'absolute',
    left: '-24px',
    top: '-24px',
    fontSize: '12px',
    color: '#6b7280',
    fontWeight: '500',
  },
  floorRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '16px',
    marginBottom: '10px',
  },
  floorLabel: {
    width: '40px',
    fontSize: '13px',
    fontWeight: '600',
    color: '#6b7280',
  },
  roomsContainer: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '8px',
  },
  roomCell: {
    width: '44px',
    height: '36px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '13px',
    borderRadius: '4px',
    borderStyle: 'solid',
    borderWidth: '1px',
    transition: 'background-color 0.2s',
  },
  bookingSummary: {
    backgroundColor: '#f0f9ff',
    border: '1px solid #bae6fd',
    padding: '16px 20px',
    borderRadius: '8px',
    color: '#0369a1',
  },
  summaryTitle: {
    margin: '0 0 10px 0',
    fontSize: '16px',
  }
};
